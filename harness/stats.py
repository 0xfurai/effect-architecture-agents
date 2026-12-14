"""Statistical tests for the paper. Standard library only.

    python3 stats.py ../results/main.*.jsonl --out ../results/main_stats.json

Binary outcomes: Wilson intervals, Fisher exact tests (two-sided), Newcombe interval for a
difference of proportions. Cost outcomes: permutation test stratified by task. Holm
correction inside each family of comparisons.
"""
import argparse
import json
import random
from collections import defaultdict
from math import comb, sqrt
from pathlib import Path
from statistics import mean

from analyze import load, perfect, usage_total

Z = 1.959964
PAIRS = [("classical", "typed"), ("classical", "effect"), ("typed", "effect"),
         ("effect", "effect_nodocs"), ("effect", "effect_docs"), ("effect_nodocs", "effect_docs")]
BINARY = {
    "perfect": perfect,
    "fault_ok": lambda r: r["fault_ok"],
    "functional_ok": lambda r: r["functional_ok"],
    "typecheck_ok": lambda r: r["typecheck_ok"],
}
COSTS = {
    "perfect_stratified": lambda r: float(perfect(r)),
    "turns": lambda r: r["num_turns"] or 0,
    "tokens": usage_total,
    "output_tokens": lambda r: (r.get("usage") or {}).get("output_tokens") or 0,
    "wall_s": lambda r: r["wall_s"],
    "fault_fraction": lambda r: r["fault"]["passed"] / r["fault"]["total"] if r["fault"]["total"] else 0.0,
}


def wilson(k: int, n: int) -> tuple[float, float]:
    if n == 0:
        return (0.0, 1.0)
    p = k / n
    centre = (p + Z * Z / (2 * n)) / (1 + Z * Z / n)
    half = Z * sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / (1 + Z * Z / n)
    return (max(0.0, centre - half), min(1.0, centre + half))


def newcombe(k1: int, n1: int, k2: int, n2: int) -> tuple[float, float]:
    """Interval for p1 - p2 (Newcombe 1998, method 10)."""
    l1, u1 = wilson(k1, n1)
    l2, u2 = wilson(k2, n2)
    p1, p2 = k1 / n1, k2 / n2
    low = (p1 - p2) - sqrt((p1 - l1) ** 2 + (u2 - p2) ** 2)
    high = (p1 - p2) + sqrt((u1 - p1) ** 2 + (p2 - l2) ** 2)
    return (low, high)


def fisher(k1: int, n1: int, k2: int, n2: int) -> float:
    """Two-sided Fisher exact test: sum of tables that are not more probable."""
    total, successes = n1 + n2, k1 + k2
    weight = lambda a: comb(n1, a) * comb(n2, successes - a)
    low, high = max(0, successes - n2), min(n1, successes)
    observed = weight(k1)
    tail = sum(weight(a) for a in range(low, high + 1) if weight(a) <= observed)
    return tail / comb(total, successes)


def holm(pvalues: dict[str, float]) -> dict[str, float]:
    ordered = sorted(pvalues.items(), key=lambda item: item[1])
    adjusted, running = {}, 0.0
    for rank, (name, p) in enumerate(ordered):
        running = max(running, min(1.0, p * (len(ordered) - rank)))
        adjusted[name] = running
    return adjusted


def by_task(rows: list[dict], measure) -> dict[str, list[float]]:
    out = defaultdict(list)
    for row in rows:
        out[row["task"]].append(measure(row))
    return out


def stratified_diff(a: dict[str, list[float]], b: dict[str, list[float]]) -> float:
    """Mean over tasks of (mean of b - mean of a)."""
    tasks = [t for t in a if t in b]
    return mean(mean(b[t]) - mean(a[t]) for t in tasks)


def permutation(a: dict[str, list[float]], b: dict[str, list[float]], rounds: int, rng: random.Random) -> float:
    """Two-sided permutation test. Labels are shuffled inside each task."""
    tasks = [t for t in a if t in b]
    observed = abs(stratified_diff(a, b))
    hits = 0
    for _ in range(rounds):
        sa, sb = {}, {}
        for t in tasks:
            pool = a[t] + b[t]
            rng.shuffle(pool)
            sa[t], sb[t] = pool[: len(a[t])], pool[len(a[t]):]
        hits += abs(stratified_diff(sa, sb)) >= observed - 1e-12
    return (hits + 1) / (rounds + 1)


def binary_tests(groups: dict[str, list[dict]]) -> dict:
    out = {}
    for name, test in BINARY.items():
        rows, raw = {}, {}
        for left, right in PAIRS:
            if left not in groups or right not in groups:
                continue
            k1, n1 = sum(map(test, groups[left])), len(groups[left])
            k2, n2 = sum(map(test, groups[right])), len(groups[right])
            key = f"{left} vs {right}"
            raw[key] = fisher(k1, n1, k2, n2)
            rows[key] = {"left": [k1, n1], "right": [k2, n2], "p_fisher": round(raw[key], 5),
                         "diff_ci95": [round(x, 4) for x in newcombe(k2, n2, k1, n1)]}
        for key, p in holm(raw).items():
            rows[key]["p_holm"] = round(p, 5)
        out[name] = rows
    return out


def cost_tests(groups: dict[str, list[dict]], rounds: int, rng: random.Random) -> dict:
    out = {}
    for name, measure in COSTS.items():
        rows, raw = {}, {}
        for left, right in PAIRS:
            if left not in groups or right not in groups:
                continue
            a, b = by_task(groups[left], measure), by_task(groups[right], measure)
            key = f"{left} vs {right}"
            raw[key] = permutation(a, b, rounds, rng)
            left_mean = mean(mean(v) for v in a.values())
            diff = stratified_diff(a, b)
            rows[key] = {"left_mean": round(left_mean, 3), "diff_right_minus_left": round(diff, 3),
                         "relative": round(diff / left_mean, 4) if left_mean else None,
                         "p_perm": round(raw[key], 5)}
        for key, p in holm(raw).items():
            rows[key]["p_holm"] = round(p, 5)
        out[name] = rows
    return out


def proportions(groups: dict[str, list[dict]]) -> dict:
    out = {}
    for cond, rows in groups.items():
        out[cond] = {}
        for name, test in BINARY.items():
            k, n = sum(map(test, rows)), len(rows)
            out[cond][name] = {"k": k, "n": n, "ci95": [round(x, 4) for x in wilson(k, n)]}
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--rounds", type=int, default=20000)
    ap.add_argument("--ceiling", nargs="*", default=["deepseek/deepseek-v4.1-flash-1017"])
    ap.add_argument("--seed", type=int, default=20261203)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    models = defaultdict(lambda: defaultdict(list))
    for row in load(args.inputs):
        models[row["model"]][row["condition"]].append(row)
    summary = {}
    for model, groups in sorted(models.items()):
        summary[model] = {"proportions": proportions(groups), "binary": binary_tests(groups),
                          "cost": cost_tests(groups, args.rounds, rng)}
    pooled = defaultdict(list)
    for model, groups in models.items():
        if model not in args.ceiling:
            for cond, rows in groups.items():
                pooled[cond] += [{**r, "task": f'{model} | {r["task"]}'} for r in rows]
    if pooled:
        summary["pooled_below_ceiling"] = {"proportions": proportions(pooled), "binary": binary_tests(pooled),
                                           "cost": cost_tests(pooled, args.rounds, rng)}
    args.out.write_text(json.dumps(summary, indent=1) + "\n")
    for model, part in summary.items():
        print(model)
        for key, row in part["binary"]["perfect"].items():
            print(f'  perfect {key:32s} {row["left"]} {row["right"]} p={row["p_fisher"]} holm={row["p_holm"]}')
        for key, row in part["cost"]["perfect_stratified"].items():
            print(f'  perf-st {key:32s} {row["left_mean"]} {row["diff_right_minus_left"]:+} p={row["p_perm"]} holm={row["p_holm"]}')
        for key, row in part["cost"]["turns"].items():
            print(f'  turns   {key:32s} {row["left_mean"]} {row["diff_right_minus_left"]:+} p={row["p_perm"]} holm={row["p_holm"]}')


if __name__ == "__main__":
    main()
