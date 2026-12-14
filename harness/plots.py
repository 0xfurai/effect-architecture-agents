"""Figures of the paper, from the summary and statistics files.

    .venv/bin/python plots.py ../results/all_summary.json ../results/all_stats.json ../figures
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

CONDITIONS = ["classical", "typed", "effect_nodocs", "effect", "effect_docs"]
LABELS = ["Classical", "Typed", "Effect\nno docs", "Effect\nshipped", "Effect\nannounced"]
MODELS = ["deepseek/deepseek-v4.1-flash-1017", "qwen/qwen3.7-flash", "openai/gpt-5-nano"]
NAMES = {MODELS[0]: "DeepSeek V4.1 Flash", MODELS[1]: "Qwen 3.7 Flash", MODELS[2]: "GPT-5 nano"}
COLORS = ["#4c72b0", "#55a868", "#c9a227", "#dd8452", "#c44e52"]
TASKS = ["T1_refund", "T2_rate_limit", "T3_timeout", "T4_retry", "T5_bulk_cancel"]


def fig_perfect(stats: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4), sharey=True)
    for ax, model in zip(axes, MODELS):
        props = stats[model]["proportions"]
        for i, cond in enumerate(CONDITIONS):
            cell = props[cond]["perfect"]
            rate = cell["k"] / cell["n"]
            low, high = cell["ci95"]
            ax.bar(i, rate, color=COLORS[i], yerr=[[rate - low], [high - rate]], capsize=3)
            ax.text(i, 1.04, f'{cell["k"]}/{cell["n"]}', ha="center", fontsize=8)
        ax.set_xticks(range(5), LABELS, fontsize=7)
        ax.set_ylim(0, 1.15)
        ax.set_title(NAMES[model], fontsize=10)
    axes[0].set_ylabel("Share of perfect sessions")
    fig.tight_layout()
    fig.savefig(out / "fig_perfect.png", dpi=200)


def fig_cost(summary: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(9, 3.4))
    width = 0.26
    for m, model in enumerate(MODELS):
        cells = [summary["by_model_condition"][f"{model} | {c}"] for c in CONDITIONS]
        xs = [i + (m - 1) * width for i in range(5)]
        axes[0].bar(xs, [c["turns_mean"] for c in cells], width, label=NAMES[model])
        axes[1].bar(xs, [c["tokens_mean"] / 1000 for c in cells], width, label=NAMES[model])
    for ax, label in zip(axes, ("Mean turns per session", "Mean tokens per session (thousands)")):
        ax.set_xticks(range(5), LABELS, fontsize=7)
        ax.set_ylabel(label)
    axes[0].legend(fontsize=7)
    fig.tight_layout()
    fig.savefig(out / "fig_cost.png", dpi=200)


def fig_tasks(summary: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.2), sharey=True)
    for ax, model in zip(axes, MODELS):
        grid = [[summary["by_model_condition_task"][f"{model} | {c} | {t}"]["fault_fraction_mean"]
                 for c in CONDITIONS] for t in TASKS]
        image = ax.imshow(grid, vmin=0, vmax=1, cmap="RdYlGn", aspect="auto")
        for y, row in enumerate(grid):
            for x, value in enumerate(row):
                ax.text(x, y, f"{value:.2f}", ha="center", va="center", fontsize=7)
        ax.set_xticks(range(5), LABELS, fontsize=5.5)
        ax.set_yticks(range(5), [t.split("_", 1)[0] for t in TASKS])
        ax.set_title(NAMES[model], fontsize=10)
    fig.colorbar(image, ax=axes, shrink=0.8, label="Mean share of hidden fault tests passed")
    fig.savefig(out / "fig_tasks.png", dpi=200, bbox_inches="tight")


def main() -> None:
    summary = json.loads(Path(sys.argv[1]).read_text())
    stats = json.loads(Path(sys.argv[2]).read_text())
    out = Path(sys.argv[3])
    out.mkdir(exist_ok=True)
    fig_perfect(stats, out)
    fig_cost(summary, out)
    fig_tasks(summary, out)


if __name__ == "__main__":
    main()
