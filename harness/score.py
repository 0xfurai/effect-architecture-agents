"""Score one workspace after a trial: build state, visible tests, hidden suites, static measures."""
import hashlib
import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HIDDEN = ROOT / "hidden"
FIXTURE = ROOT / "fixture"


def run(cmd: list[str], cwd: Path, env: dict | None = None, timeout: int = 300) -> subprocess.CompletedProcess:
    full_env = dict(os.environ, **(env or {}))
    try:
        return subprocess.run(cmd, cwd=cwd, env=full_env, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, "", "timeout")


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else ""


def suite(ws: Path, targets: list[str]) -> dict:
    """Run hidden test files against the workspace. Returns passed/total and failed names."""
    out = ws.parent / "hidden_report.json"
    out.unlink(missing_ok=True)
    cmd = ["npx", "vitest", "run", *targets, "--reporter=json", f"--outputFile={out}"]
    proc = run(cmd, HIDDEN, {"APP_ROOT": str(ws)})
    if not out.exists():
        return {"passed": 0, "total": 0, "failed": ["<suite did not run>"], "error": proc.stderr[-400:]}
    tests = [t for f in json.loads(out.read_text())["testResults"] for t in f["assertionResults"]]
    failed = [t["fullName"] for t in tests if t["status"] != "passed"]
    return {"passed": len(tests) - len(failed), "total": len(tests), "failed": failed}


def static_metrics(ws: Path) -> dict:
    proc = run(["node", str(ROOT / "harness" / "metrics.mjs"), str(ws)], HIDDEN)
    return json.loads(proc.stdout) if proc.returncode == 0 else {"error": proc.stderr[-300:]}


def metric_delta(ws: Path, arm: str) -> dict:
    after, before = static_metrics(ws), static_metrics(FIXTURE / arm)
    return {k: after[k] - before[k] for k in after if k in before and isinstance(after[k], int)}


def all_pass(result: dict) -> bool:
    return result["total"] > 0 and result["passed"] == result["total"]


def score(ws: Path, task: dict, arm: str) -> dict:
    hidden = task["hidden"]
    functional = suite(ws, [f"{hidden}/functional.test.ts"])
    fault = suite(ws, [f"{hidden}/fault.test.ts"])
    regression = suite(ws, task["baseline"])
    return {
        "typecheck_ok": run(["npx", "tsc", "--noEmit"], ws).returncode == 0,
        "visible_tests_ok": run(["npx", "vitest", "run"], ws).returncode == 0,
        "drivers_untouched": sha(ws / "src/drivers.ts") == sha(FIXTURE / arm / "src/drivers.ts"),
        "functional": functional,
        "fault": fault,
        "regression": regression,
        "functional_ok": all_pass(functional),
        "fault_ok": all_pass(fault),
        "regression_ok": all_pass(regression),
        "static_delta": metric_delta(ws, arm),
    }


if __name__ == "__main__":
    import sys
    tasks = {t["id"]: t for t in json.loads((ROOT / "harness/tasks.json").read_text())}
    print(json.dumps(score(Path(sys.argv[1]).resolve(), tasks[sys.argv[2]], sys.argv[3]), indent=1))
