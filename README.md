# effect-architecture-agents

An experiment harness and data set about one question: **does the architecture style of a TypeScript service change how well a coding agent extends it?**

One payment service exists in three implementations with the same behavior: exceptions and classes (`classical`), hand-written `Result` types and injected functions (`typed`), and Effect 4.2 (`effect`). Headless Claude Code sessions receive feature tasks, and hidden black-box suites with fault injection score each result.

The paper is in `paper/`.

## Contents

| Path | Content |
|---|---|
| `fixture/classical`, `fixture/typed`, `fixture/effect` | The three implementations of the service |
| `fixture/_shared` | Files that are the same in all arms: boundary types, drivers, visible tests |
| `hidden/baseline` | Hidden baseline fault suite (35 tests) |
| `hidden/equivalence` | Differential property test of the three implementations |
| `hidden/tasks` | Hidden functional and fault suites for tasks T1 to T5 |
| `reference/` | A reference solution for each task and arm (15 patches) |
| `harness/tasks.json`, `harness/conditions.py` | Task prompts and conditions |
| `harness/run_agents.py`, `harness/extend.py` | Session runner, and the runner of stage 2 |
| `harness/score.py`, `harness/metrics.mjs` | Scorer and static measures |
| `harness/analyze.py`, `stats.py`, `constructs.py`, `plots.py` | Analysis and figures |
| `results/` | One row for each session (`*.jsonl`, 601 sessions), summaries and statistics |
| `figures/` | Plots made from `results/` |

## Conditions

| Condition | Implementation | Library documentation |
|---|---|---|
| `classical` | exceptions and classes | not applicable |
| `typed` | hand-written `Result` types | not applicable |
| `effect_nodocs` | Effect | removed from the package |
| `effect` | Effect | shipped in the package, not mentioned |
| `effect_docs` | Effect | shipped, and the project note tells the agent to read it |

## Data

| Files | Sessions |
|---|---|
| `results/main.<condition>.jsonl` | DeepSeek V4.1 Flash, 5 conditions × 5 tasks × 5 repetitions |
| `results/main2.<model>.<condition>.jsonl` | Qwen 3.7 Flash and GPT-5 nano. Repetitions 0 to 2 are stage 1 (all conditions). Repetitions 3 to 9 are stage 2 (`classical`, `typed`, `effect`) |
| `results/pilot*.jsonl` | Three pilots with DeepSeek V4.1 Flash |
| `results/probe*.jsonl` | Model-selection sessions |
| `results/all_*.json`, `stage1_*.json`, `stage2_*.json` | Summaries and statistics for all data and for each stage |

One row is one session. The main fields are `typecheck_ok`, `visible_tests_ok`, `functional_ok`, `fault_ok`, `regression_ok`, `fault` (passed and total hidden fault tests), `num_turns`, `usage`, `static_delta`, `library_reads` and `library_doc_reads`. The wall times of stage 2 are not valid, because the computer slept during parts of that run.

## Check the instrument without agents

Requires Node.js and pnpm.

```sh
(cd hidden && pnpm install)
sh harness/validate_fixture.sh
```

The script checks that each implementation passes its visible tests and the hidden baseline suite, that the three implementations behave the same, and that each reference solution passes the hidden suites of its task.

## Rebuild the analysis

```sh
cd harness
python3 analyze.py ../results/main.*.jsonl ../results/main2.*.jsonl --out ../results/all_summary.json
python3 stats.py ../results/main.*.jsonl ../results/main2.*.jsonl --out ../results/all_stats.json
python3 plots.py ../results/all_summary.json ../results/all_stats.json ../figures   # needs matplotlib
```

`constructs.py` needs the saved diffs of the sessions, which are not in this repository; its output is in `results/constructs.json`.

## Run sessions

Sessions need the Claude Code CLI and an OpenRouter key in the environment variable `OPENROUTER_API_KEY`. Set `EFFECT_RUNS_BASE` to a folder outside your home folder; each session gets a fresh workspace and an empty agent configuration folder there.

```sh
cd harness
python3 run_agents.py --label test --model deepseek/deepseek-v4.1-flash-1017 --conditions classical --tasks T1_refund --reps 1 --out ../results/test.jsonl
```

## License

MIT. See `LICENSE`.
