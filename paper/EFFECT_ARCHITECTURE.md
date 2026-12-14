# Does Architecture Style Matter to a Coding Agent? A Controlled Study of Exceptions, Typed Results and Effect in TypeScript

**Yevhen Piotrovskyi**  
Independent Researcher — Software Architecture and Production AI Systems  
Version 1.1 — 3 December 2026

---

## Abstract

**Context.** Practitioners claim that code with typed errors and typed dependencies, for example code written with the Effect library, is easier for coding agents than code with exceptions and classes. The claim mixes three things: the typed discipline, the library, and the knowledge that a model has of the library.

**Objective.** To measure how the architecture style of an existing TypeScript service changes the success, the fault handling and the cost of a coding agent that extends it, and to separate the three things.

**Method.** One payment service was written three times with the same behavior: with exceptions and classes (classical), with hand-written `Result` types and injected functions (typed), and with Effect 4.2. A differential property test with 2,000 random command sequences found no difference between the three. Agents received five feature tasks. Hidden black-box suites with fault injection scored each result. The Effect arm had three documentation levels: removed, shipped in the package, and announced. We ran 485 headless Claude Code sessions with three models (DeepSeek V4.1 Flash, Qwen 3.7 Flash, GPT-5 nano) in two stages, after 63 pilot sessions and 52 model-selection sessions. The second stage (210 sessions for the two weaker models) was added after a look at the first stage, and the paper reports both stages separately and together.

**Results.** With DeepSeek V4.1 Flash every session passed every suite in every condition (25 of 25 in each of five conditions; the 95% interval for a difference between two arms is ±13 percentage points). Architecture changed only the cost: the Effect arm needed 29% more turns and 84% more tokens than the classical arm (Holm-adjusted p = 0.0003), and the typed arm did not differ from the classical arm. With the two weaker models and 100 sessions for each arm, the classical and typed arms were equal (50 and 47 perfect sessions) and the Effect arm was lower (35; difference to classical −15 points, 95% interval −28 to −1, Fisher p = 0.045, not significant after correction over all comparisons). A lead of the typed arm in the first stage (19 of 30 against 13 of 30) did not repeat in the second stage. The Effect cost premium repeated in all three models (weaker models pooled: +26% turns, +52% tokens, Holm-adjusted p = 0.0003). The weakest model wrote no Effect timeout or retry operator in 32 sessions and used `Promise.race` and `setTimeout` inside Effect code. An announcement of the shipped documentation made the agents read it (25 of 25 sessions) and added 68% to the tokens, with no gain in correctness.

**Conclusions.** In this study the architecture style did not decide if a capable agent succeeded. It decided the price. The typed discipline without a library was equal to exceptions in outcome and cost. The library added cost for every model and, for weaker models, the data point to fewer correct changes and not to more. The results come from one service, five tasks and three models.

**Keywords:** coding agents, software architecture, error handling, typed errors, Effect, TypeScript, fault injection, controlled experiment.

---

## 1. Introduction

A team that adopts coding agents must decide what code the agents will work in. One popular answer comes from the functional TypeScript community: put errors and dependencies into the types. In the Effect library a function has the type `Effect<A, E, R>`. `A` is the result, `E` is the list of failures, and `R` is the list of services that the function needs. A practitioner report states the argument directly: all errors are in the return type, so an agent can read the failure paths from the signatures [18]. A second report says that a lint error or a type error is the best prompt [19].

The argument is reasonable, and it is not tested. It also mixes three causes:

1. **The discipline.** Errors are values in a typed channel, and dependencies are explicit. A team can have this with thirty lines of its own code.
2. **The library.** Effect adds a runtime, a large API and its own idioms.
3. **Model knowledge.** Models know popular styles better. Effect version 4 became the stable line in 2026, and most training data shows version 3 or older, or no Effect.

A comparison of "Effect code" with "normal code" cannot tell which of the three causes an observed difference. This study uses three arms and a documentation factor to separate them.

The study gives five results.

- For a capable low-cost model, the style did not change the outcome: 125 of 125 sessions were correct under fault injection.
- The style changed the cost. Effect cost 84% more tokens than the classical style, and the hand-written typed style cost the same as the classical style.
- For weaker models, exceptions and hand-written typed results gave the same success rate (50 and 47 of 100), and Effect gave a lower one (35 of 100). The Effect cost premium was present for these models also. The weakest model left the Effect paradigm when the task had no example in the code.
- A first stage with 15 sessions for each cell showed a lead of the typed arm. A second stage with 35 more sessions for each cell did not repeat it. We report this because small agent experiments of this size are common.
- Documentation that ships inside the package was not read unless the project note announced it. When announced, it was always read, and it increased cost only.

The paper reports null results as null results. The value of the study is the instrument (three equivalent implementations with hidden fault suites), the separation of the three causes, and the cost measurements.

## 2. Background and Related Work

### 2.1 Types and compiler feedback for models and agents

Krishnamurthi and Flatt tested how the form of type-error output changes agent success in Shplait, a teaching language. Of 872 final programs that type-checked, 854 (97.9%) passed all semantic tests [1]. Kjellberg et al. gave 16 models a C compiler in a loop on 699 tasks; compile success increased by 5.3 to 79.4 percentage points [2]. Li and Krishnamachari moved GPT-5 from 22 to 54 solved Idris exercises of 56 with compiler-error iteration [3]. These studies show that type feedback helps a model to converge. They do not vary the architecture of an existing code base.

Lee, Ul Hassan and Hindle mined TypeScript pull requests and found that agents add `any` about nine times more often than humans (2.16 against 0.24 per pull request) [4]. This gives the type-escape measure used here.

### 2.2 Code properties as a treatment for agents

Trivedi and Schmitt built six pairs of repositories that differ only in code cleanliness and ran 660 Claude Code trials. The pass rate did not change (0.913 against 0.921), and the cleaner code decreased tokens by 7 to 8% [5]. Their design is the model for this study, and their result predicts ours: the outcome was flat and the cost moved. Zhu et al. measured maintainability pressures in repository edits; dependency control was the hardest dimension (4.3% pass) [6]. Dente et al. showed that agent performance decreases when structural constraints accumulate (27 points on average) [7]. Zhu, Tsantalis and Rigby found that architectural smells in generated repositories grow with size [8]. These studies measure what agents produce. The architecture style as the controlled input is not their subject.

### 2.3 Paradigm and library knowledge

Lang et al. found that models are weaker in functional languages and write imperative code there: imperative patterns appeared in 80 to 94% of GPT-5 outputs in OCaml, Haskell and Scala [9]. Misra et al. showed that code generation for a specific library version is hard (48–51% success) [10]. Chen et al. found that retrieval of API documentation improves results for less common libraries by 83 to 220%, and that example code contributes most [11]. Liu et al. found the same for new APIs: examples alone gave 67.2% against 3.2% for mechanism descriptions [12]. These results motivate the documentation factor of this study and the "paradigm escape" measure.

### 2.4 Error handling in generated code

Ren et al. found incomplete exception handling in 88% of ChatGPT outputs for 92 Java tasks [13]. Li et al. found that 35.2% of model outputs were less robust than the human reference, mostly because of missing condition checks [14]. Exception handling is also a known source of defects in human code [15]. These are function-level studies with no architecture treatment.

### 2.5 Gap

Searches on 2 and 3 December 2026 found no study that (a) uses the architecture style of one system as the controlled variable for agent work, (b) separates typed discipline from a specific library, or (c) evaluates Effect with coding agents. The closest sources are practitioner reports [18, 19].

## 3. Research Questions

- **RQ1 (outcome).** Does the architecture style change how often an agent delivers a change that is functionally correct and correct under injected faults?
- **RQ2 (discipline or library).** When there is a difference, does it come from the typed discipline or from the library?
- **RQ3 (knowledge).** Does version-exact documentation change the result in the Effect arm?
- **RQ4 (cost and mechanism).** How does the style change turns, tokens, type escapes and the constructs that the agent writes?

Hypotheses before the first run: H1, the typed arms pass more fault tests than the classical arm; H2, the typed arm without a library is at least as good as Effect; H3, documentation improves the Effect arm; H4, Effect costs more turns. The pilots showed that H1 could not be tested with the first model (Section 6.1), and the design changed as Section 4.6 describes.

## 4. Study Design

### 4.1 Test object

The test object is a small order and payment service. Callers build it with `createApp(drivers)` and send commands (`placeOrder`, `getOrder`, `cancelOrder`, `shipOrder`) to `app.handle`, which returns a response and never rejects. The drivers are Promise-based fakes of third-party SDKs (payment gateway, inventory, notifier, rate limiter, clock). They fail with a `DriverError` that has a `kind`.

Five service rules are the same in all arms: the boundary never rejects; driver failures map to error codes by fixed rules; a failed command changes no stored order; a failed command leaves nothing behind in external systems (compensation, with a warning when the compensation fails); notifications are best effort.

The service exists in three implementations:

| Arm | Errors | Dependencies | Size (source lines) |
|---|---|---|---|
| Classical | `AppError` classes, `throw` and `try/catch` | classes with constructor parameters | 593 |
| Typed | tagged values in a hand-written `Result<T, E>` | functions with a `deps` argument | 681 |
| Effect | `Schema.TaggedError` in the error channel | `Context.Service` and layers | 619 |

All three have the same folders (domain, ports, adapters, use cases, composition root), the same boundary types, the same driver file and the same seven visible tests. The Effect arm uses Effect 4.2.0, the `latest` version on npm on 2 December 2026. TypeScript runs in strict mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.

Each trial workspace has a project note, `CLAUDE.md`, with the service rules and three to five sentences about the architecture of the arm.

### 4.2 Equivalence of the arms

A difference between arms is meaningful only if the arms behave the same before the agent starts. Three checks support this.

- A baseline fault suite of 35 hidden tests passes in all three arms.
- A differential property test (fast-check, 2,000 runs, fixed seed) sends the same random command sequences, with random driver faults, to all three implementations and compares responses, warnings and driver calls. It found no difference.
- A seeded defect in one arm made both the baseline suite and the differential test fail, so the checks can detect a difference.

### 4.3 Tasks

| Task | Change | Example of the pattern in the code |
|---|---|---|
| T1 refund | refund through the gateway when a paid order is cancelled, with a new error code and compensation rules | present (the charge adapter) |
| T2 rate limit | ask a limiter driver before an order is placed | present (other adapters) |
| T3 timeout | 200 ms limit for the charge call | absent |
| T4 retry | up to 3 attempts for one failure kind only | absent |
| T5 bulk cancel | a new command that cancels many orders concurrently and reports each result | absent |

The prompts state the required behavior and do not name a technique. T3 to T5 were added after two pilots showed that agents solve T1 and T2 by copying an existing adapter (Section 6.1).

### 4.4 Conditions

| Condition | Arm | Library documentation |
|---|---|---|
| `classical` | Classical | not applicable |
| `typed` | Typed | not applicable |
| `effect_nodocs` | Effect | removed from the package |
| `effect` | Effect | shipped in the package, not mentioned |
| `effect_docs` | Effect | shipped, and the project note tells the agent to read it |

During the build we found that the `effect` package itself ships agent documentation: `AGENTS.md`, `CLAUDE.md` and an `ai-docs` folder, about 470 kB. The documentation factor therefore has three levels, and the middle level is what a team gets by default. RQ1 and RQ2 use `classical`, `typed` and `effect`. RQ3 uses the three Effect conditions.

### 4.5 Procedure and measures

Each trial is one headless Claude Code session (version 2.1.335, `claude -p`) with a model served through OpenRouter. The agent can read, search and edit files and can run the type-check and the visible tests. It has at most 60 turns. Each workspace is a fresh copy of an installed template outside the home folder, with an empty agent configuration folder, so no instruction file of the experimenter can enter the session.

After the session, a scorer that the agent never sees runs:

- the type-check and the visible tests;
- the hidden functional suite of the task (3 to 6 tests);
- the hidden fault suite of the task (9 to 15 tests): driver errors of each kind, unknown kinds, non-`DriverError` errors, synchronous throws, rejected strings, malformed and null results, calls that never answer, late answers;
- the regression suite (28 or 33 baseline tests).

A session is **perfect** when all five checks pass. This is the primary outcome. The secondary outcome is the share of hidden fault tests passed. Static measures come from the TypeScript syntax tree of the diff: added `any`, casts, non-null assertions, `ts-ignore`, silent `catch` blocks, and Effect escape calls. Cost measures are turns, tokens and wall time. The transcript gives the number of sessions that read the library source or its documentation. A script counts which constructs the diff adds (for example `Effect.timeout` or `Promise.race`).

The 15 reference solutions (5 tasks, 3 arms) pass all suites.

### 4.6 Models and size

The first model was DeepSeek V4.1 Flash (`deepseek-v4.1-flash-1017`). Three pilots with it were at the ceiling (Section 6.1). Harder tasks would have become artificial, so we added a capability gradient. We probed ten more low-cost models on two tasks (52 sessions) and kept those that completed the agent loop and were neither at the ceiling nor at the floor: Qwen 3.7 Flash and GPT-5 nano. GPT-5 nano was listed in August 2025, before Effect 4 was the stable line, which makes RQ3 a real test for it.

The main run has two stages.

- **Stage 1 (275 sessions).** DeepSeek, 5 conditions × 5 tasks × 5 repetitions = 125; Qwen and GPT-5 nano, 5 × 5 × 3 = 75 each. The sizes were fixed before the run.
- **Stage 2 (210 sessions).** After stage 1, the weaker models showed a possible lead of the typed arm with only 15 sessions for each cell. We then decided to add 7 repetitions for the conditions `classical`, `typed` and `effect`, for both weaker models and all five tasks (2 × 3 × 5 × 7 = 210). The plan, with the size and the rule that no third stage follows, was written down before the first stage-2 session. All 210 sessions were completed and none was excluded.

Stage 2 was decided after a look at the data. For this reason Section 6.2 gives stage 1, stage 2 and the combined numbers side by side. Stage 2 alone is an independent sample, and its tests are not affected by the look. The combined tests are, and we read them with that caution. The documentation conditions were not extended; RQ3 uses stage 1 only.

Between the stages the agent harness updated itself from version 2.1.335 to 2.1.336. Each comparison between arms is inside one stage or is balanced over the stages, so the update cannot favor an arm.

The first budget of the study was 20 US dollars and was raised for stage 2. The billed total was 11.64 dollars for 601 sessions (7.97 dollars before stage 2 and 3.67 dollars for stage 2).

### 4.7 Analysis

Binary outcomes: Wilson 95% intervals, two-sided Fisher exact tests, and Newcombe intervals for differences [20, 21]. Cost and fraction outcomes: two-sided permutation tests on the difference of means, with labels shuffled inside each task (20,000 rounds, fixed seed). Each family of six comparisons for one model has a Holm correction [22]; stage 2 alone has three conditions and thus a family of three. A pooled analysis for the two models below the ceiling uses model and task as the stratum. The combined numbers come from `results/all_summary.json`, `results/all_stats.json` and `results/constructs.json`; the files with the prefix `stage1_` and `stage2_` hold the numbers of each stage.

## 5. Instrument Validation

The scorer was run on an unchanged workspace and on each of the 15 reference solutions. The unchanged workspace failed the task suites, and every reference solution passed all suites. A free script (`harness/validate_fixture.sh`) repeats the baseline suites, the differential test and all reference patches. An unchanged workspace is not at zero on the fault fraction: for example, the baseline passes 7 of the 15 T4 fault tests, because those tests describe behavior that must not change. The fault fraction is therefore a relative measure, and the perfect-session rate is the primary one.

## 6. Results

### 6.1 Pilots and design changes

| Pilot | Tasks | Project note | Classical | Typed | Effect |
|---|---|---|---|---|---|
| 1 | T1, T2 | with service rules | 6/6 | 6/6 | 6/6 |
| 2 | T1, T2 | service rules removed | 6/6 | 6/6 | 5/6 |
| 3 | T3, T4, T5 | with service rules | 9/9 | 9/9 | 9/9 |

The numbers are perfect sessions with DeepSeek V4.1 Flash. Sixty-two of 63 pilot sessions were perfect. The one miss was in the Effect arm without rules: the agent did not check that the limiter answer was a boolean. Removal of the prose rules did not open a gap, and tasks without an example in the code did not open a gap. We then moved to the capability gradient of Section 4.6.

The probe showed how narrow the useful band is. Six models between 8 and 30 billion parameters either did not complete the agent loop or did not change the code. They also cost more for each session than DeepSeek, because they have no cheap cached input.

### 6.2 RQ1 and RQ2: outcome by arm

![Share of perfect sessions by model and condition, with Wilson 95% intervals. For the two weaker models the documentation conditions have stage 1 only](figures/fig_perfect.png)

**Table 1. Perfect sessions.**

| Model | Stage | Classical | Typed | Effect, no docs | Effect, shipped docs | Effect, announced docs |
|---|---|---|---|---|---|---|
| DeepSeek V4.1 Flash | 1 | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 |
| Qwen 3.7 Flash | 1 | 9/15 | 12/15 | 6/15 | 9/15 | 6/15 |
| | 2 | 25/35 | 18/35 | – | 16/35 | – |
| | 1 + 2 | 34/50 | 30/50 | – | 25/50 | – |
| GPT-5 nano | 1 | 4/15 | 7/15 | 2/15 | 3/15 | 4/15 |
| | 2 | 12/35 | 10/35 | – | 7/35 | – |
| | 1 + 2 | 16/50 | 17/50 | – | 10/50 | – |
| Qwen + GPT-5 nano | 1 | 13/30 | 19/30 | 8/30 | 12/30 | 10/30 |
| | 2 | 37/70 | 28/70 | – | 23/70 | – |
| | 1 + 2 | 50/100 | 47/100 | – | 35/100 | – |

**DeepSeek V4.1 Flash.** All 125 sessions were perfect. Each arm has a Wilson interval of 86.7% to 100%, and the Newcombe interval for a difference between two arms is −13.3 to +13.3 percentage points. The study can exclude a large effect of the style for this model. It cannot exclude a small one.

**Models below the ceiling, stage 1.** The typed arm was first for both models. Pooled, it was 20 points above classical (Fisher p = 0.20; stratified permutation p = 0.09) and 23 points above Effect with shipped docs (Fisher p = 0.12; permutation p = 0.06). Classical and Effect differed by 3 points. No difference was significant, and with 30 sessions for each arm only a difference of roughly 35 points would have been detected reliably. This result was the reason for stage 2.

**Stage 2.** The typed lead did not repeat. The typed arm was 13 points below the classical arm (28 against 37 of 70; Fisher p = 0.18). The classical arm was now first for both models, and the Effect arm last: 23 against 37 of 70, a difference of −20 points (Newcombe interval −35 to −4; Fisher p = 0.026; stratified permutation p = 0.011, Holm-adjusted over the three stage-2 comparisons p = 0.032).

**Stages 1 and 2 together.** Classical 50, typed 47 and Effect 35 of 100.

- Typed against classical: −3 points (interval −17 to +11; Fisher p = 0.78). The two styles without a library are equal within the precision of the study.
- Effect against classical: −15 points (interval −28 to −1; Fisher p = 0.045; stratified permutation p = 0.015). After the Holm correction over the six comparisons of the family the permutation p-value is 0.089.
- Effect against typed: −12 points (interval −25 to +2; Fisher p = 0.11).

The direction is the same for both models (Qwen: 34, 30 and 25 of 50; GPT-5 nano: 16, 17 and 10 of 50), and no single-model comparison of perfect sessions is significant.

**Table 2. Components of the outcome for the models below the ceiling (sessions that pass, of 50; stages 1 and 2).**

| Model | Condition | Type-check | Functional | Fault | Regression | Perfect | Mean share of fault tests |
|---|---|---|---|---|---|---|---|
| Qwen 3.7 Flash | Classical | 45 | 38 | 36 | 48 | 34 | 0.85 |
| | Typed | 45 | 40 | 36 | 46 | 30 | 0.82 |
| | Effect, shipped | 41 | 41 | 29 | 44 | 25 | 0.78 |
| GPT-5 nano | Classical | 31 | 34 | 27 | 45 | 16 | 0.67 |
| | Typed | 36 | 38 | 27 | 47 | 17 | 0.72 |
| | Effect, shipped | 22 | 20 | 22 | 40 | 10 | 0.61 |

The components show where the Effect arm loses. For GPT-5 nano the hidden functional suite passed in 20 of 50 Effect sessions, against 34 of 50 classical sessions (Holm-adjusted p = 0.044) and 38 of 50 typed sessions (Holm-adjusted p = 0.003). Pooled over both models, the type-check passed in 63 of 100 Effect sessions and in 81 of 100 typed sessions (Holm-adjusted p = 0.043). For Qwen the loss is in the fault suite (29 against 36 of 50, not significant).

Answer to RQ1: for the capable model, no. For the weaker models, the two styles without a library do not differ, and the Effect arm has fewer perfect sessions. The evidence for the second statement is moderate: it is significant in the independent second stage, and it does not pass the correction over all six comparisons in the combined data.

Answer to RQ2: the typed discipline alone gave no benefit and no cost against exceptions. Where a difference exists, it belongs to the library, and it is negative.

![Mean share of hidden fault tests passed, by task and condition](figures/fig_tasks.png)

Two tasks carry most of the gap between the Effect arm and the other arms.

- **T5, bulk cancel.** No Effect session of the weaker models was perfect (0 of 20), against 6 of 20 classical and 8 of 20 typed sessions. The cause is the compiler: the type-check passed in 2 of 20 Effect sessions, 8 of 20 classical sessions and 11 of 20 typed sessions. The agents wrote the concurrent loop with `Effect.forEach` or `Effect.all` in 17 of 20 sessions, and in two sessions the code passed every hidden suite and did not compile. T5 was hard in every arm; the Effect types made it harder.
- **T2, rate limit.** The fault suite sends a limiter answer that is not a boolean (`null`, `1`, the string `'true'`), and a service rule says that a result without the declared type is an internal error. Qwen made the run-time check in 8 of 10 classical sessions, 6 of 10 typed sessions and 1 of 10 Effect sessions.

One failure does not depend on the arm. GPT-5 nano accepted the limiter answer without a check in 35 of its 36 T2 sessions, over all conditions. The same miss was the only miss of DeepSeek in the pilots. A type in the signature (`Promise<boolean>`) did not make this model check the value at run time, in any style. In T4, GPT-5 nano often added no retry or one that changed the behavior for other failure kinds, again in all arms (5 perfect sessions of 30).

### 6.3 RQ3: documentation

The shipped documentation was not used unless it was announced. In the `effect` condition, 0 of 25 DeepSeek sessions, 0 of 50 Qwen sessions and 0 of 50 GPT-5 nano sessions opened it. In the `effect_docs` condition, 25 of 25 DeepSeek sessions and 14 of 15 Qwen sessions opened it; GPT-5 nano opened it in 2 of 15, so one sentence in the project note was enough for two models and not for the third.

The agents did read the library when they needed it, but they read the type declaration files: 14 of 25 DeepSeek sessions in each of the two conditions without an announcement. All of these reads were in T3 to T5, where the code had no example (14 of 15 sessions), and none was in T1 or T2 (0 of 10). The weaker models read the declaration files less often: 21 of 50 Qwen sessions and 7 of 50 GPT-5 nano sessions in the `effect` condition.

Reading the documentation did not improve the outcome. For DeepSeek there was no room. For Qwen and GPT-5 nano the perfect-session rate with announced docs (10 of 30) was not above the rate with shipped docs in the same stage (12 of 30). The documentation comparisons for these models use stage 1 only, with 15 sessions for each cell, and have low power.

One comparison in stage 1 was significant: for GPT-5 nano, removal of the documentation from the package decreased the mean share of fault tests from 0.69 to 0.31 (Holm-adjusted p = 0.037), and functional passes from 7 to 2 of 15. We cannot explain it by reading, because this model opened no documentation file in the `effect` condition. Qwen does not show the effect (0.79 and 0.77). The harness can load a nested instruction file when the agent touches a folder, which is one possible path. We report the result as an observation that needs a replication, not as support for H3.

### 6.4 RQ4: cost

![Mean turns and tokens for each session](figures/fig_cost.png)

**Table 3. Cost for each session (means). For Qwen and GPT-5 nano the first, second and fourth columns have 50 sessions and the documentation columns have the 15 sessions of stage 1.**

| Model | Measure | Classical | Typed | Effect, no docs | Effect, shipped | Effect, announced |
|---|---|---|---|---|---|---|
| DeepSeek V4.1 Flash | Turns | 29.1 | 31.0 | 35.3 | 37.4 | 40.0 |
| | Tokens (thousands) | 307 | 320 | 444 | 567 | 745 |
| | Wall time (s) | 50 | 58 | 75 | 69 | 81 |
| Qwen 3.7 Flash | Turns | 39.8 | 37.9 | 51.3 | 47.8 | 49.5 |
| | Tokens (thousands) | 874 | 895 | 1,468 | 1,264 | 1,637 |
| GPT-5 nano | Turns | 24.3 | 27.5 | 30.8 | 32.9 | 29.4 |
| | Tokens (thousands) | 687 | 865 | 1,181 | 1,108 | 1,004 |

Wall time is given for DeepSeek only. The computer slept during parts of stage 2, so the wall times of that stage are not valid. Turns and tokens are not affected.

For DeepSeek, where all sessions succeed and the cost comparison is clean:

- Effect against classical: +8.4 turns (+29%) and +84% tokens, both with Holm-adjusted p = 0.0003.
- Effect against typed: +6.5 turns (+21%, p = 0.001) and +77% tokens (p = 0.0003).
- Typed against classical: +1.9 turns (p = 0.18) and +4% tokens (p = 0.60). The discipline alone was free.
- Announced docs against no docs: +68% tokens (p = 0.0003). Shipped but not announced docs against no docs: +28% tokens (p = 0.029), although no session opened a documentation file; the path is the same open question as in Section 6.3.

For the weaker models the pattern is the same, and with 100 sessions for each arm it is significant (pooled, Holm-adjusted p-values):

- Effect against classical: +8.3 turns (+26%, p = 0.0003) and +52% tokens (p = 0.0003).
- Effect against typed: +7.7 turns (+24%, p = 0.0003) and +35% tokens (p = 0.0005).
- Typed against classical: +0.6 turns (+2%, p = 1.0) and +13% tokens (unadjusted p = 0.10). For GPT-5 nano alone the typed arm needed 23% more output tokens than the classical arm (p = 0.008); for Qwen it needed 7% fewer.

The Effect premium is significant for each of the two models alone (Qwen: +20% turns, p = 0.031, and +45% tokens, p = 0.0009; GPT-5 nano: +35% turns, p = 0.0006, and +61% tokens, p = 0.0003) and in stage 2 alone (pooled: +28% turns and +55% tokens, both p = 0.0001). It is the most stable result of the study: three models, two stages, the same direction and a similar size. For the weaker models the cost is not conditional on success, so a part of the premium is the price of sessions that failed.

### 6.5 RQ4: what the agents wrote

**Table 4. Sessions in the three Effect conditions that used the Effect operator for the task (of the sessions for that task).**

| Model | T3: `Effect.timeout…` | T4: `Effect.retry` or `Schedule` | T5: `Effect.forEach` or `Effect.all` |
|---|---|---|---|
| DeepSeek V4.1 Flash | 15/15 | 13/15 | 15/15 |
| Qwen 3.7 Flash | 8/16 | 4/16 | 16/16 |
| GPT-5 nano | 0/16 | 0/16 | 13/16 |

DeepSeek worked inside the paradigm. GPT-5 nano did not: for the timeout it wrote `Promise.race` with `setTimeout` inside the Effect adapter in 8 of 16 sessions and no Effect operator in any. Qwen was between the two: it used `Effect.timeout` in half of the sessions and an Effect retry in a quarter. This is the paradigm escape that Lang et al. report for functional languages [9], now inside a library. The escape was not always wrong, since a `Promise.race` inside `Effect.tryPromise` can pass the timeout tests, but it removes the property that the library was chosen for.

Type escapes were rare for DeepSeek (4 to 7 casts for each condition over 25 sessions, no `any`). GPT-5 nano added type escapes in every arm: 99 in the 50 typed sessions (44 `any`, 51 casts), 60 in the classical sessions and 56 in the Effect sessions. In stage 1 the classical arm had only 8, and the contrast looked larger than it is. Qwen added almost no `any` (1 in 150 sessions) and 16 to 26 casts for each arm. Over all 485 sessions the agents added 7 silent `catch` blocks, and one session changed the driver file.

Self-verification differed by model more than by arm: DeepSeek ran the type-check about twice for each session in every arm, Qwen about four times, and GPT-5 nano once or less (0.8 to 1.0 in the three main arms). The model that checked least also had the lowest type-check pass rate.

### 6.6 Summary by research question

| Question | Answer in this study |
|---|---|
| RQ1 | No effect of style on correctness for a capable model (125/125). For weaker models: classical and typed equal (50 and 47 of 100), Effect lower (35 of 100; moderate evidence). |
| RQ2 | The typed discipline without a library equals exceptions in outcome and cost. The library costs more and, for weaker models, tends to succeed less. |
| RQ3 | Shipped docs are not read unless announced. Announced docs are read and add cost, with no gain in correctness. One unexplained positive effect of the shipped docs for one model. |
| RQ4 | Effect: +29% turns and +84% tokens for the capable model, +26% turns and +52% tokens for the weaker models. The weakest model escaped from the Effect paradigm on new patterns. |

## 7. Discussion

**The outcome was flat and the cost moved.** This is the pattern that Trivedi and Schmitt found for code cleanliness [5]. A capable agent with a compiler and tests in its loop converges on a correct change in each of the three styles. The style decides how many steps the convergence takes. For the Effect arm, the extra steps are reads of the library declaration files and more repair cycles.

**The claim of the practitioners is not confirmed.** The claim is that typed errors help agents. In these data the typed discipline neither helped nor hurt: 47 against 50 perfect sessions of 100 for the weaker models, and a similar cost. The library that most people name when they make the claim cost more for every model and had fewer perfect sessions for the weaker models. The mechanism is visible in the components: the weaker models did not get the Effect code through the compiler as often (63 against 81 of 100 for the typed arm), and they did not stay inside the paradigm. A strict type system helps an agent only if the agent can satisfy it. This study gives no reason to adopt a large library for the sake of the agents, and one reason for care when the agents are weak models.

**A small first stage pointed in a wrong direction.** With 15 sessions for each cell, the typed arm led by 20 points when the two models were pooled, in both models. With 35 more sessions for each cell the lead was gone and the order of the classical and the typed arm was the opposite. Many agent comparisons in blogs and in papers use 3 to 5 runs for each cell. Our stage 1 is an example of what such a size can show by chance. The cost results did not have this problem: they were stable from the first stage.

**Types in a signature do not replace a rule about run-time values.** The most stable failure in the study, the unchecked limiter answer, was the same in all arms. The declared type of the driver was `boolean`, and the service rule asked for a run-time check. The models followed the type and not the rule. Schema validation at the boundary is a design decision that no arm made for the agent, and the Effect arm, which has a schema module, did not lead the agents to use it.

**Documentation in a package is not documentation in the context.** Library authors now ship agent documentation inside npm packages. In 125 sessions with the documentation present and not announced, no agent opened it. One sentence in the project note changed this for two of three models. The earlier study of this series found the same for executable checks: an announcement triggers use [16].

**Model capability is the larger variable.** The spread between models (25 of 25 against 16 of 50 in the classical arm) is much larger than any spread between arms. A team that asks "which architecture is best for agents" should first ask which model it will use.

## 8. Threats to Validity

**Construct.** "Architecture style" is three specific implementations by one author. Another author could write a better classical or a better Effect version. The differential test supports equal behavior, not equal quality. The primary outcome depends on hidden suites that encode one reading of the service rules; the reference solutions show that the reading can be satisfied in each arm.

**Internal.** The three arms differ in size (593 to 681 lines) and in the text of the architecture note. The design changed after the pilots: three tasks and two models were added. These changes are reported in Sections 4.6 and 6.1. The size of stage 1 was fixed before it started. Stage 2 was decided after a look at stage 1; its size and its stop rule were fixed before its first session, all planned sessions are in the analysis, and the stages are reported separately. The agent harness changed by one patch version between the stages, and the computer slept during parts of stage 2, which makes the wall times of that stage invalid and has no effect on the other measures. The model-selection probe used tasks of the study, so the two added models were selected for being between floor and ceiling on these tasks; they were not selected by arm difference, but the probe did show arm-level results for one session each. One run stopped when the machine was low on memory; the 36 missing sessions were run again with the same settings and each session is independent. The effect of shipped documentation without any recorded read (Sections 6.3 and 6.4) shows that the harness has at least one path that the transcript measures do not capture.

**Statistical.** The DeepSeek result excludes differences above 13 points only. The main comparisons for the weaker models have 50 sessions for each cell and 100 pooled; the documentation comparisons have 15 and 30. The combined tests include stage 1, which was seen before stage 2 was planned, so their p-values are not those of a design with a fixed size. The stage-2 tests do not have this problem, but the hypothesis that stage 2 supports (Effect below classical) was not the one that stage 1 suggested (typed above the two others). We therefore describe the outcome difference for the Effect arm as moderate evidence. Many comparisons were made; p-values are reported with and without the Holm correction. After correction, the cost differences, the type-check and functional differences of Section 6.2 and one documentation effect remain significant. A large part of the outcome gap comes from two tasks (T2 and T5), so the result depends on the task set.

**External.** One service of about 600 lines, five tasks, one agent harness, three low-cost models, one library and one version. Larger code bases may favor explicit dependencies more, because the agent cannot read everything. Frontier models were not tested; the DeepSeek result suggests that they would also be at the ceiling on these tasks. Token cost depends on provider caching rules.

## 9. Conclusion

We built one service in three behavior-equivalent architecture styles and let coding agents extend it in 485 sessions under hidden fault injection. For a capable model the style did not change correctness and did change cost: Effect needed 84% more tokens than exceptions, and hand-written typed results needed the same as exceptions. For weaker models, exceptions and hand-written typed results gave the same success rate, and Effect gave a lower rate (35 against 50 of 100 sessions) at 52% more tokens. A lead of the typed style in a small first stage did not repeat in a larger second stage. Agents did not read documentation that ships in the package unless the project note announced it, and the announced documentation increased cost without a gain.

The practical reading is short. Choose the architecture for the humans who maintain the system. If typed errors are the goal, the discipline is enough for the agent. If Effect is the choice for other reasons, a capable agent can work in it, at a higher price for each change, and a weak agent will fail more often.

Future work: larger code bases where the agent cannot read all files, frontier and local models on harder tasks, a replication of the documentation effect, and schema validation at the boundary as a fourth arm.

## Reproducibility

The repository (https://github.com/0xfurai/effect-architecture-agents) contains the three implementations, the hidden suites, the differential test, the 15 reference patches, the harness, every result row (`results/*.jsonl`, 601 sessions) and the analysis scripts.

- `sh harness/validate_fixture.sh` checks the baselines, the equivalence and the references. It needs no model.
- `python3 harness/run_agents.py --conditions … --model …` runs sessions, and `python3 harness/extend.py` runs stage 2. Both need an OpenRouter key in the environment.
- `python3 harness/analyze.py`, `harness/stats.py`, `harness/constructs.py` and `harness/plots.py` produce every table and figure of this paper from the result rows.

## Declarations

**Funding.** No external funding. The author paid the model costs (11.64 US dollars).

**Conflicts of interest.** The author has no relation to the authors of Effect or to the model providers.

**Author contributions (CRediT).** Yevhen Piotrovskyi: conceptualization, methodology, software, investigation, formal analysis, data curation, visualization, writing.

**Declaration of generative AI and AI-assisted technologies in the writing process.** During the preparation of this work the author used an AI coding assistant (Claude Code) to help build the fixture and the harness and to draft and edit the text. The author reviewed and edited the content as needed and takes full responsibility for the content of the publication. The subjects of the experiment are AI agents; this is the object of the study.

**Data availability.** All data and code are available at https://github.com/0xfurai/effect-architecture-agents.

## References

[1] S. Krishnamurthi and M. Flatt, "Type-Error Ablation and AI Coding Agents," arXiv:2606.01522, 2026.

[2] V. Kjellberg, M. Staron, and F. Fotrousi, "From LLMs to Agents in Programming: The Impact of Providing an LLM with a Compiler," arXiv:2601.12146, 2026.

[3] M. Li and B. Krishnamachari, "Compiler-Guided Inference-Time Adaptation: Improving GPT-5 Programming Performance in Idris," arXiv:2602.11481, 2026.

[4] I. Lee, T. Ul Hassan, and A. Hindle, "Mining Type Constructs Using Patterns in AI-Generated Code," in *Proc. 23rd Int. Conf. on Mining Software Repositories (MSR '26)*, 2026. arXiv:2602.17955.

[5] P. Trivedi and O. Schmitt, "Does Code Cleanliness Affect Coding Agents? A Controlled Minimal-Pair Study," arXiv:2605.20049, 2026.

[6] H. Zhu, Q. Zhang, J. Wang, Z. Yang, and Y. Qiu, "Needle in the Repo: A Benchmark for Maintainability in AI-Generated Repository Edits," arXiv:2603.27745, 2026.

[7] F. Dente, D. Satriani, and P. Papotti, "Constraint Decay: The Fragility of LLM Agents in Backend Code Generation," in *Third Conference on Language Modeling (COLM 2026)*, 2026. arXiv:2605.06445.

[8] Y. Zhu, N. Tsantalis, and P. C. Rigby, "AI-Generated Smells: An Analysis of Code and Architecture in LLM and Agent-Driven Development," arXiv:2605.02741, 2026.

[9] N.-A. H. Lang, E. Lang, T. Le-Cong, B. Le, and Q.-T. Huynh, "Perish or Flourish? A Holistic Evaluation of Large Language Models for Code Generation in Functional Programming," arXiv:2601.02060, 2026.

[10] D. Misra et al., "GitChameleon 2.0: Evaluating AI Code Generation Against Python Library Version Incompatibilities," arXiv:2507.12367, 2025.

[11] J. Chen, S. Chen, J. Cao, J. Shen, and S.-C. Cheung, "When LLMs Meet API Documentation: Can Retrieval Augmentation Aid Code Generation Just as It Helps Developers?" arXiv:2503.15231, 2025.

[12] J. Liu, Y. Peng, J. Niu, and H. Wen, "NovelAPIBench: Diagnosing How A Code LLM Learns to Use Novel APIs," arXiv:2606.03657, 2026.

[13] X. Ren, X. Ye, D. Zhao, Z. Xing, and X. Yang, "From Misuse to Mastery: Enhancing Code Generation with Knowledge-Driven AI Chaining," in *Proc. 38th IEEE/ACM Int. Conf. on Automated Software Engineering (ASE 2023)*, 2023. arXiv:2309.15606.

[14] Z. Li, M. Liu, A. Li, K. He, Y. Wang, X. Peng, and Z. Zheng, "A Preliminary Study on the Robustness of Code Generation by Large Language Models," arXiv:2503.20197, 2025.

[15] F. Ebert, F. Castor, and A. Serebrenik, "An exploratory study on exception handling bugs in Java programs," *Journal of Systems and Software*, vol. 106, pp. 82–101, 2015, doi:10.1016/j.jss.2015.04.066.

[16] Y. Piotrovskyi, "Executable Architecture for Coding Agents: Prose Rules, Discoverable Contracts, and In-Loop Gates," manuscript, 2026.

[17] Effect, "Effect: a TypeScript library for typed errors, dependencies and concurrency," version 4.2.0, npm package `effect`, 2026. https://effect.website

[18] Fiberplane, "How we use Effect and ast-grep to make our codebase work better with agents," DEV Community, 2026. https://dev.to/fiberplane/how-we-use-effect-and-ast-grep-to-make-our-codebase-work-better-with-agents-493j

[19] R. (romanonthego), "The best agent prompt is a lint error," DEV Community, 2026. https://dev.to/romanonthego/the-best-agent-prompt-is-a-lint-error-3kim

[20] E. B. Wilson, "Probable inference, the law of succession, and statistical inference," *Journal of the American Statistical Association*, vol. 22, no. 158, pp. 209–212, 1927.

[21] R. G. Newcombe, "Interval estimation for the difference between independent proportions: comparison of eleven methods," *Statistics in Medicine*, vol. 17, no. 8, pp. 873–890, 1998.

[22] S. Holm, "A simple sequentially rejective multiple test procedure," *Scandinavian Journal of Statistics*, vol. 6, no. 2, pp. 65–70, 1979.
