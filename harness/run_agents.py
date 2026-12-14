"""Run coding-agent trials: conditions x tasks x repetitions. Appends to a results .jsonl file.

Each trial: a fresh clone of one implementation (with node_modules), a project note as
CLAUDE.md, one headless Claude Code session against OpenRouter, then scoring with the hidden
suites.

    python3 run_agents.py --dry-run
    python3 run_agents.py --conditions classical effect --tasks T1_refund --reps 1   # costs money

Isolation (see ../../scientific_arch/research.md): workspaces and the Claude Code config
folder are outside the home folder and outside temp folders; each trial has its own TMPDIR.
"""
import argparse
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from conditions import CONDITIONS, EFFECT_DOCS, PILOT, project_note, task_prompt
from score import FIXTURE, ROOT, score

BASE = Path(os.environ.get("EFFECT_RUNS_BASE", "/Users/Shared/effect-agent-runs"))
TEMPLATES = BASE / "rt" / "templates"
CONFIG_DIR = BASE / "rt" / ".claude_config"
TASKS = {t["id"]: t for t in json.loads((ROOT / "harness/tasks.json").read_text())}
GIT_ID = ["-c", "user.email=h@x", "-c", "user.name=harness"]

ALLOWED = ["Read", "Edit", "Write", "Glob", "Grep", "Bash(npm run typecheck:*)", "Bash(npm test:*)",
           "Bash(npm run test:*)", "Bash(npx tsc:*)", "Bash(npx vitest:*)", "Bash(ls:*)", "Bash(cat:*)",
           "Bash(grep:*)", "Bash(find:*)", "Bash(git diff:*)", "Bash(git status:*)"]

# US$ per 1M tokens (input, cached input, output): list prices, used only for an estimate.
# Billed spend is read from the OpenRouter key before and after a run.
PRICES = {"deepseek/deepseek-v4.1-flash-1017": (0.30, 0.006, 1.20)}


def sh(cmd: list[str], cwd: Path) -> str:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True).stdout


def ensure_template(arm: str) -> Path:
    """One installed copy of the implementation; trials clone it."""
    template = TEMPLATES / arm
    if (template / "node_modules").exists():
        return template
    template.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(FIXTURE / arm, template, ignore=shutil.ignore_patterns("node_modules", "pnpm-lock.yaml"))
    subprocess.run(["npm", "install", "--no-audit", "--no-fund", "--silent"], cwd=template, check=True)
    return template


def strip_effect_docs(ws: Path) -> None:
    for name in EFFECT_DOCS:
        target = ws / "node_modules/effect" / name
        if target.is_dir():
            shutil.rmtree(target)
        else:
            target.unlink(missing_ok=True)


def prepare(run_dir: Path, condition_name: str) -> Path:
    condition = CONDITIONS[condition_name]
    ws = run_dir / "ws"
    run_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(["cp", "-Rc", str(ensure_template(condition["arm"])), str(ws)], check=True)  # APFS clone
    if condition["docs"] == "stripped":
        strip_effect_docs(ws)
    note = (ws / "PROJECT.md").read_text()
    (ws / "PROJECT.md").unlink()
    (ws / "CLAUDE.md").write_text(project_note(note, condition))
    (ws / ".gitignore").write_text("node_modules/\n")
    sh(["git", "init", "-q"], ws)
    sh(["git", *GIT_ID, "add", "-A"], ws)
    sh(["git", *GIT_ID, "commit", "-qm", "base"], ws)
    return ws


def command(prompt: str, args) -> list[str]:
    return ["claude", "-p", prompt, "--output-format", "stream-json", "--verbose", "--model", args.model,
            "--max-turns", str(args.max_turns), "--max-budget-usd", str(args.budget),
            "--setting-sources", "project,local", "--permission-mode", "acceptEdits",
            "--no-session-persistence", "--strict-mcp-config", "--allowedTools", *ALLOWED]


def agent_env(model: str, tmp: Path) -> dict:
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise SystemExit("Set OPENROUTER_API_KEY in your shell first (never paste keys into files).")
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    tmp.mkdir(parents=True, exist_ok=True)
    return dict(os.environ, ANTHROPIC_BASE_URL="https://openrouter.ai/api", ANTHROPIC_API_KEY="",
                ANTHROPIC_AUTH_TOKEN=key, ANTHROPIC_MODEL=model, CLAUDE_CODE_SUBAGENT_MODEL=model,
                ANTHROPIC_DEFAULT_SONNET_MODEL=model, ANTHROPIC_DEFAULT_HAIKU_MODEL=model,
                ANTHROPIC_DEFAULT_OPUS_MODEL=model, CLAUDE_CONFIG_DIR=str(CONFIG_DIR), TMPDIR=str(tmp))


def parse_events(stdout: str) -> list[dict]:
    events = []
    for line in stdout.splitlines():
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return events


def tool_calls(events: list[dict]) -> list[dict]:
    blocks = [b for e in events if e.get("type") == "assistant"
              for b in (e.get("message", {}).get("content") or []) if isinstance(b, dict)]
    return [b for b in blocks if b.get("type") == "tool_use"]


def tool_stats(events: list[dict]) -> dict:
    """What the agent did: self-run checks, library reads, edited files."""
    calls = tool_calls(events)
    inputs = [json.dumps(c.get("input", {})) for c in calls]
    commands = [c.get("input", {}).get("command", "") for c in calls if c.get("name") == "Bash"]
    edited = sorted({c.get("input", {}).get("file_path", "") for c in calls if c.get("name") in ("Edit", "Write")})
    library = [i for i in inputs if "node_modules/effect" in i]
    return {"tool_calls": len(calls),
            "self_typecheck_runs": sum("typecheck" in c or "tsc" in c for c in commands),
            "self_test_runs": sum("npm test" in c or "vitest" in c or "run test" in c for c in commands),
            "library_reads": len(library),
            "library_doc_reads": sum(any(d in i for d in EFFECT_DOCS) for i in library),
            "edited_files": [str(Path(p).name) for p in edited if p]}


def estimate_cost(model: str, usage: dict | None) -> float | None:
    prices = PRICES.get(model)
    if not prices or not usage:
        return None
    fresh = (usage.get("input_tokens") or 0) + (usage.get("cache_creation_input_tokens") or 0)
    cached = usage.get("cache_read_input_tokens") or 0
    return round((fresh * prices[0] + cached * prices[1] + (usage.get("output_tokens") or 0) * prices[2]) / 1e6, 5)


def invoke(ws: Path, cmd: list[str], env: dict, timeout: int, transcript: Path) -> dict:
    start = time.time()
    try:
        stdout = subprocess.run(cmd, cwd=ws, env=env, capture_output=True, text=True, timeout=timeout).stdout
    except subprocess.TimeoutExpired as exc:
        stdout = exc.stdout.decode() if isinstance(exc.stdout, bytes) else (exc.stdout or "")
    transcript.write_text(stdout)
    events = parse_events(stdout)
    results = [e for e in events if e.get("type") == "result"]
    out = dict(results[-1]) if results else {"is_error": True, "subtype": "no result event"}
    keep = ("num_turns", "duration_ms", "is_error", "subtype", "usage")
    return {**{k: out.get(k) for k in keep}, **tool_stats(events), "wall_s": round(time.time() - start, 1)}


def trial(args, condition: str, task_id: str, rep: int) -> dict:
    run_dir = args.runs_dir / args.label / condition / task_id / str(rep)
    if run_dir.exists():
        shutil.rmtree(run_dir)
    ws = prepare(run_dir, condition)
    cmd = command(task_prompt(TASKS[task_id]["prompt"], CONDITIONS[condition]), args)
    if args.dry_run:
        print("workspace:", ws, "\n", " ".join(repr(c) for c in cmd[:6]), "...")
        return {}
    out = invoke(ws, cmd, agent_env(args.model, run_dir / "tmp"), args.timeout, run_dir / "transcript.jsonl")
    sh(["git", "add", "-A"], ws)
    (run_dir / "diff.patch").write_text(sh(["git", "diff", "--cached", "HEAD"], ws))
    arm = CONDITIONS[condition]["arm"]
    return {"condition": condition, "arm": arm, "task": task_id, "rep": rep, "model": args.model, **out,
            "est_cost_usd": estimate_cost(args.model, out.get("usage")),
            "diff_stat": sh(["git", "diff", "--cached", "--shortstat", "HEAD"], ws).strip(),
            **score(ws, TASKS[task_id], arm)}


def report(row: dict) -> None:
    fault = row["fault"]
    print(row["condition"], row["task"], row["rep"], "| tsc", row["typecheck_ok"], "| functional",
          row["functional_ok"], "| fault", f"{fault['passed']}/{fault['total']}", "| regression",
          row["regression_ok"], "| turns", row["num_turns"], "| est $", row["est_cost_usd"], flush=True)


def check_isolation() -> None:
    for path in (BASE,):
        if Path.home() in path.parents or str(path).startswith(("/tmp", "/private/tmp")):
            raise SystemExit(f"{path}: must be outside the home folder and outside temp folders")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--conditions", nargs="+", default=PILOT, choices=list(CONDITIONS))
    ap.add_argument("--tasks", nargs="+", default=list(TASKS), choices=list(TASKS))
    ap.add_argument("--reps", type=int, default=1)
    ap.add_argument("--first-rep", type=int, default=0)
    ap.add_argument("--model", default="deepseek/deepseek-v4.1-flash-1017")
    ap.add_argument("--label", default="pilot")
    ap.add_argument("--max-turns", type=int, default=60)
    ap.add_argument("--budget", type=float, default=3.0)
    ap.add_argument("--timeout", type=int, default=1500)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--out", type=Path, default=None)
    args = ap.parse_args()
    check_isolation()
    args.runs_dir = BASE / "runs"
    out = (args.out or ROOT / "results" / f"{args.label}.jsonl").resolve()
    for rep in range(args.first_rep, args.first_rep + args.reps):
        for condition in args.conditions:
            for task_id in args.tasks:
                row = trial(args, condition, task_id, rep)
                if row:
                    with out.open("a") as fh:
                        fh.write(json.dumps(row) + "\n")
                    report(row)


if __name__ == "__main__":
    main()
