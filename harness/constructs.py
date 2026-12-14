"""Count the constructs that the agents added, from the saved diffs of each session.

    python3 constructs.py /Users/Shared/effect-agent-runs/runs ../results/constructs.json

A session counts for a construct when one added line matches its pattern.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

LABELS = {"main": "deepseek/deepseek-v4.1-flash-1017", "main_openai_gpt-5-nano": "openai/gpt-5-nano",
          "main_qwen_qwen3_7-flash": "qwen/qwen3.7-flash"}
PATTERNS = {
    "effect_timeout": r"Effect\.timeout\w*",
    "effect_retry": r"Effect\.retry|Schedule\.",
    "effect_concurrency": r"Effect\.(forEach|all)\b",
    "promise_race": r"Promise\.race",
    "set_timeout": r"setTimeout",
    "promise_all": r"Promise\.all(Settled)?",
    "loop": r"\b(for|while)\s*\(",
}


def added_lines(patch: Path) -> str:
    lines = patch.read_text(errors="ignore").splitlines()
    return "\n".join(l[1:] for l in lines if l.startswith("+") and not l.startswith("+++"))


def count(folder: Path) -> dict:
    hits, sessions = Counter(), 0
    for patch in sorted(folder.glob("*/diff.patch")):
        sessions += 1
        text = added_lines(patch)
        hits.update(name for name, pattern in PATTERNS.items() if re.search(pattern, text))
    return {"sessions": sessions, **{name: hits[name] for name in PATTERNS}}


def main() -> None:
    runs, out = Path(sys.argv[1]), Path(sys.argv[2])
    table = {}
    for label, model in LABELS.items():
        for cond in sorted(p.name for p in (runs / label).iterdir() if p.is_dir()):
            for task in sorted(p.name for p in (runs / label / cond).iterdir() if p.is_dir()):
                table[f"{model} | {cond} | {task}"] = count(runs / label / cond / task)
    out.write_text(json.dumps(table, indent=1) + "\n")


if __name__ == "__main__":
    main()
