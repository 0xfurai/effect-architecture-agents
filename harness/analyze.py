"""Aggregate trial rows into the tables of the paper.

    python3 analyze.py ../results/main.jsonl [more.jsonl ...] --out ../results/main_summary.json

Every number in the paper must come from the file this script writes.
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean, median

ESCAPES = ("any", "cast", "nonNull", "tsIgnore")


def load(paths: list[Path]) -> list[dict]:
    return [json.loads(line) for p in paths for line in p.read_text().splitlines() if line.strip()]


def usage_total(row: dict) -> int:
    usage = row.get("usage") or {}
    keys = ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")
    return sum(usage.get(k) or 0 for k in keys)


def perfect(row: dict) -> bool:
    keys = ("typecheck_ok", "visible_tests_ok", "functional_ok", "fault_ok", "regression_ok")
    return all(row[k] for k in keys)


def fraction(part: dict) -> float:
    return part["passed"] / part["total"] if part["total"] else 0.0


def count(rows: list[dict], test) -> int:
    return sum(1 for r in rows if test(r))


def escapes(row: dict) -> int:
    return sum(max(row["static_delta"].get(k, 0), 0) for k in ESCAPES)


def cell(rows: list[dict]) -> dict:
    """Summary of one group of trials."""
    n = len(rows)
    delta = lambda key: sum(max(r["static_delta"].get(key, 0), 0) for r in rows)
    return {
        "n": n,
        "typecheck_ok": count(rows, lambda r: r["typecheck_ok"]),
        "functional_ok": count(rows, lambda r: r["functional_ok"]),
        "fault_ok": count(rows, lambda r: r["fault_ok"]),
        "regression_ok": count(rows, lambda r: r["regression_ok"]),
        "perfect": count(rows, perfect),
        "fault_fraction_mean": round(mean(fraction(r["fault"]) for r in rows), 4),
        "functional_fraction_mean": round(mean(fraction(r["functional"]) for r in rows), 4),
        "turns_mean": round(mean(r["num_turns"] or 0 for r in rows), 1),
        "turns_median": median(r["num_turns"] or 0 for r in rows),
        "tokens_mean": round(mean(usage_total(r) for r in rows)),
        "output_tokens_mean": round(mean((r.get("usage") or {}).get("output_tokens") or 0 for r in rows)),
        "wall_s_mean": round(mean(r["wall_s"] for r in rows), 1),
        "est_cost_usd": round(sum(r["est_cost_usd"] or 0 for r in rows), 4),
        "sessions_with_type_escape": count(rows, lambda r: escapes(r) > 0),
        "type_escapes": {k: delta(k) for k in ESCAPES},
        "silent_catch": delta("silentCatch"),
        "effect_escape": delta("effectEscape"),
        "throw_added": delta("throwStatement"),
        "try_added": delta("tryStatement"),
        "lines_added_mean": round(mean(r["static_delta"].get("lines", 0) for r in rows), 1),
        "sessions_with_library_read": count(rows, lambda r: r["library_reads"] > 0),
        "sessions_with_doc_read": count(rows, lambda r: r["library_doc_reads"] > 0),
        "self_typecheck_mean": round(mean(r["self_typecheck_runs"] for r in rows), 2),
        "self_test_mean": round(mean(r["self_test_runs"] for r in rows), 2),
        "agent_errors": count(rows, lambda r: r["is_error"] or r["subtype"] != "success"),
        "drivers_changed": count(rows, lambda r: not r["drivers_untouched"]),
    }


def group(rows: list[dict], *keys: str) -> dict:
    buckets = defaultdict(list)
    for row in rows:
        buckets[" | ".join(str(row[k]) for k in keys)].append(row)
    return {name: cell(items) for name, items in sorted(buckets.items())}


def failed_tests(rows: list[dict]) -> dict:
    """How often each hidden fault test failed, by condition."""
    table = defaultdict(lambda: defaultdict(int))
    for row in rows:
        for name in row["fault"]["failed"]:
            table[f'{row["model"]} | {row["task"]} | {name}'][row["condition"]] += 1
    return {name: dict(by) for name, by in sorted(table.items())}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--examples", type=Path, default=Path(__file__).parent / "tasks.json")
    args = ap.parse_args()
    example = {t["id"]: t.get("example", "present") for t in json.loads(args.examples.read_text())}
    rows = load(args.inputs)
    for row in rows:
        row["example"] = example[row["task"]]
    summary = {
        "trials": len(rows),
        "by_model_condition": group(rows, "model", "condition"),
        "by_model_condition_example": group(rows, "model", "condition", "example"),
        "by_model_condition_task": group(rows, "model", "condition", "task"),
        "by_model_arm": group(rows, "model", "arm"),
        "failed_fault_tests": failed_tests(rows),
    }
    args.out.write_text(json.dumps(summary, indent=1) + "\n")
    for name, c in summary["by_model_condition_example"].items():
        print(f'{name:70s} n={c["n"]:3d} functional {c["functional_ok"]:3d} fault {c["fault_ok"]:3d} '
              f'perfect {c["perfect"]:3d} fault_frac {c["fault_fraction_mean"]:.2f} turns {c["turns_mean"]}')


if __name__ == "__main__":
    main()
