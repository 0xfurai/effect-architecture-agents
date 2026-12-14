"""Extension of the main run for the two models below the ceiling.

    python3 extend.py            # runs what is missing, stops when the key is almost empty

Plan, fixed on 2026-12-03 before the first extension session: repetitions 3 to 9 for the
conditions classical, typed and effect, both models, all five tasks (210 sessions). The
queue is ordered by repetition, so a stop leaves complete repetitions. A session starts
only when the key has more than MIN_BALANCE left, so no session fails for billing.
"""
import json
import os
import subprocess
import threading
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
RESULTS = HERE.parent / "results"
MODELS = {"openai_gpt-5-nano": "openai/gpt-5-nano", "qwen_qwen3_7-flash": "qwen/qwen3.7-flash"}
CONDITIONS = ["classical", "typed", "effect"]
REPS = range(3, 10)
MIN_BALANCE = 0.35
WORKERS = 4


def balance() -> float:
    request = urllib.request.Request("https://openrouter.ai/api/v1/key",
                                     headers={"Authorization": f'Bearer {os.environ["OPENROUTER_API_KEY"]}'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)["data"]["limit_remaining"]


def out_file(tag: str, condition: str) -> Path:
    return RESULTS / f"main2.{tag}.{condition}.jsonl"


def done(tag: str, condition: str) -> set:
    path = out_file(tag, condition)
    if not path.exists():
        return set()
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    return {(row["task"], row["rep"]) for row in rows}


def queue() -> list[tuple]:
    tasks = [t["id"] for t in json.loads((HERE / "tasks.json").read_text())]
    finished = {(tag, c): done(tag, c) for tag in MODELS for c in CONDITIONS}
    return [(rep, task, tag, c) for rep in REPS for task in tasks for tag in MODELS for c in CONDITIONS
            if (task, rep) not in finished[(tag, c)]]


def run(job: tuple) -> None:
    rep, task, tag, condition = job
    cmd = ["python3", "run_agents.py", "--label", f"main_{tag}", "--model", MODELS[tag],
           "--conditions", condition, "--tasks", task, "--first-rep", str(rep), "--reps", "1",
           "--budget", "30", "--timeout", "900", "--out", str(out_file(tag, condition))]
    with open(HERE / "runs_extend.log", "a") as log:
        subprocess.run(cmd, cwd=HERE, stdout=log, stderr=log)


def worker(jobs: list, lock: threading.Lock) -> None:
    while True:
        with lock:
            if not jobs or balance() < MIN_BALANCE:
                return
            job = jobs.pop(0)
        run(job)


def main() -> None:
    jobs = queue()
    print("missing sessions:", len(jobs), "balance:", round(balance(), 3))
    lock = threading.Lock()
    threads = [threading.Thread(target=worker, args=(jobs, lock)) for _ in range(WORKERS)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    print("left in queue:", len(jobs), "balance:", round(balance(), 3))


if __name__ == "__main__":
    main()
