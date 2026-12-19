# Design

How the harness turns a client's request into a checked, running app, serves its traffic, and ships changes while it runs. Decisions are numbered D and P in [`DECISIONS.md`](DECISIONS.md); gaps and limits are numbered G in [`CLAIMS.md`](CLAIMS.md). Each part ends with where it stops holding.

## The path of an order

```
Sim Hours ──relay item──▶ relay (src/relay.ts) ──▶ order store ──▶ pipeline (src/pipeline.ts)
                                                                     │
   1. discovery: ask the client's people (ask_person) ──▶ mold (rules R#, decisions D#)
   2. product home: GitHub repository + issue, made by the harness's bot account
   3. examiner writes checks ──▶ filters + agreement ──▶ split visible / hidden ──▶ Meaza answers money checks
   4. build loop: Pi writes the app ──▶ practice run ──▶ gate runs the checks (up to 4 attempts)
   5. commit (names issue and run) ──▶ deploy beside the old version ──▶ switch traffic ──▶ mark_build_complete
                                                                     │
Sim Hours ──delivery / webhook──▶ relay ──▶ live version of the app ──▶ the client's services (world MCP)
```

## 1. Front door: the relay

`src/relay.ts`, `src/front-door.ts`, `src/harness.ts`, `src/store.ts`.

The harness runs on Meaza's laptop and connects **out** to Sim Hours (Factory contract v1, D15), so it needs no public address. Four pollers wait for items (`endpoint_inbox_next`), acknowledge them, handle them and reply. An item is a call to one of our tools (`describe`, `submit_order`, `order_status`, `deliver`), a health check, or a webhook. The same `order_id` twice is one order; the same `request_id` twice returns the first answer and reaches the app once. Every delivery is logged with the version that served it (exported to `deliveries/`).

When Sim Hours does not answer, the relay waits longer each time (1, 2, 4, 8, 16, then 30 s, with a little randomness, or the Retry-After it sends) and reconnects (P128). World calls (discovery questions, contract calls) are tried again for about 2.5 minutes (P133). `npm run relay:auto` restarts the relay if it stops, and an order cut off by a restart resumes without asking its questions again (P127).

**Limits:** health checks and order confirmations have 5 and 10 s deadlines; when Sim Hours hands items out late, replies are accepted but marked expired, which our side cannot change (G67, G76). An outage longer than about 2.5 minutes still fails the order; it can be restarted in the same run with `RETRY_ORDER` (G116).

## 2. Discovery and the mold

`src/discovery.ts`, `src/mold.ts`.

A model asks the client's people one question at a time through the world's `ask_person` (at most `MAX_QUESTIONS`, default 20, within `DISCOVERY_MINUTES`, default 8; the runs used 40 and 20). It stops early when it judges every person has given what they hold. Every question and answer is appended to `conversations/<product>.jsonl`. A second call turns the conversation into a **mold**: rules (R1, R2, …), decisions (D1, …), how success is measured, the services and the kinds of delivery. Every rule cites its source: a person and question number, the request, or a **DEFAULT** with its reason. A mold that cites a question never asked is refused. A change order updates the mold to a new version (the `change-mold` stage).

**Where molds live:** `MOLD.md` beside the checks of each mold version (`runtime/checks/<product>/mold-v<N>/MOLD.md` on the harness machine), exported to this repository as `molds/<run>/<product>-mold-v<N>.md` (and inside `checks/<run>/<product>/`). The product's state file (`runtime/products/<product>/state.json`) holds the latest mold as data.

**Limits:** the questioner decides when it has heard enough; a person who repeats one rule can end discovery early. A rule nobody stated is a DEFAULT the harness chose, and is marked as one.

## 3. Product home and traceability

`src/product-home.ts`, `src/pipeline.ts` (`openHome` and the commit step).

For each product the harness's **own GitHub bot account** (token `GITHUB_BOT_TOKEN`, D18) creates a repository and, for each order, an issue ("Build … app 1.0.0" or "Change … app to 1.1.0", naming the order and the Sim Hours run). The released code is committed as the bot, with a message that names the issue and the run (`Issue: #N`, `Run: <run id>`), pushed, and the issue is closed with the version and commit. `RELEASES.md` lists every release with its commit and run; the ledger has one line per stage.

**Tracing one commit:** its message gives the issue and the run; the ledger lines of that order give each stage's model (the routing choice); the repository's owner and the commit's author are the bot.

**Limits:** if GitHub does not answer after 2 tries, the order goes on without a repository and says so (P131); that release then has no commit.

## 4. Stages and routing

`src/harness.ts` (model chains), `src/builder.ts` (`BUILDER_CHAIN`), `src/llm.ts` (`chain`), `src/ledger.ts`, `src/guard.ts`.

| Stage | Who | Models, in order |
|---|---|---|
| discovery, change-mold | `discoveryChain()` | Qwen4 35B (NVIDIA free), Gemini 3.5 / 3.1 Flash-Lite, Gemini 3.5 Flash, Nemotron 3.5 Lightning |
| examiner, agreement | `examinerChain()` | Gemini 3.5 / 3.1 Flash-Lite, Gemini 3.5 Flash, Gemma 4 31B, Nemotron 3 Ultra |
| implement (the app's code) | Pi coding agent with `BUILDER_CHAIN` | default: free Qwen4, Gemini, Kimi, Nemotron. `.env` or the shell can set another order, for example DeepSeek V4 through OpenRouter (paid) first (P125, P129) |
| judge (the app asks when text must be read) | `judgeChain()` | Qwen4, Gemini Flash-Lite, Gemma 4 26B, Nemotron; short time limits |

A chain tries its first model; if the call fails (an error, a timeout, a rate limit), it moves to the next and writes the move, with the provider's reason, to `routing.jsonl`; `RESULTS.md` lists each move and how the stage then ended. A paid key that runs out of credit (402) is skipped for the rest of the run (P125). Every stage run writes a ledger line: product, order, run, stage, model, tokens (cached input separately), seconds, outcome. A budget per run and a kill switch (a file named `KILL` in the data folder) stop work (`src/guard.ts`).

**Limits:** routing is fallback on failure, not a choice by task difficulty. Free-tier models have no price, and OpenRouter builds are not priced in the ledger either (G118), so cost is shown as tokens.

## 5. Checks and the gate

`src/examiner.ts`, `src/agreement.ts`, `src/check-review.ts`, `src/checks/`, `src/stand-in-world.ts`, `src/gate.ts`, `src/build-loop.ts`.

**Where the checks live.** The harness writes them to `runtime/checks/<product>/mold-v<N>/` on the harness machine: `cases/` (one JSON file per check), `split.json` (which are hidden and which visible), `MONEY_CHECKS.md`, `examiner-output.json` (kept and rejected, with reasons), `agreement.json`, and `approvals.json` (Meaza's answers). The builder (Pi) works only in the product's folder and is refused any read or write outside it (P106), so hidden checks stay hidden while it builds. After the runs, `npm run export-records` copies them into **this repository**: `checks/<run>/<product>/`, the gate records in `gate/<run>/<product>/`, and **`CHECKS.md`**, which lists every rule, the checks that cover it (hidden or visible, money or not, Meaza's answer, last gate result) and the rules with no check (P134). There is no separate checks repository.

**A check** is data, not code (D10): the world's starting answers (`fixtures`), the deliveries to send (`steps`, each with the status it expects), and what the app must have done (`expect`: a changing tool call, its arguments, how many times; 0 means "must not happen"). Each check cites the rules it tests.

**The examiner's configuration.** A different model family from the builder (`examinerChain()`), given the mold, the world's published tools and real sample answers read from the world, never the code. Its instructions and every filter are in `src/examiner.ts`. A check is thrown away, with the reason recorded, if it cites a rule not in the mold, gives the app no data to read, names an id no fixture answers, fakes an empty answer where the real world has content, uses fields the real tool does not return, only counts reads (P127), expects an action on an order whose reading is not set up, or expects an action with no target anywhere in the check (P132). Then the **agreement filter** (`src/agreement.ts`) shows each check's situation, without its answer, to the examiner twice; a check that both predictions contradict is dropped. The examiner tries up to 3 times, naming what was rejected and which rules have no check.

**Visible and hidden.** About 30% of the non-money checks become visible (the builder sees them as examples), only when every rule they cover is also covered by a hidden check; money checks are always hidden (`splitVisible`).

**Meaza's answers.** Every money check waits for her (`npm run approve`): she approves it or sets it aside with a reason, recorded by fingerprint, so a changed check needs a new answer. A check that is the only failure two builds in a row is put to her (keep or set aside); a build that passes without any check showing it move money or change anything asks her to release or rebuild (P124).

**The gate.** Each build runs against a stand-in copy of the client's services, made from the world's own tool list, where each check sets up its situation and the gate reads what the app did. Money checks run twice. The gate releases only when every check passes and every money check is answered; otherwise the builder gets the failed **rules** (never the checks) and tries again, up to 4 attempts. Every gate run writes a record (`gate/`). Mutation testing (`src/mutation.ts`) can plant small bugs to see which checks catch them.

**What a check misses.** A check tests one situation with made-up data, so it misses every case it does not set up (for example an amount just above a limit, G14). Rules with no check are not tested at all; `CHECKS.md` lists them (in Larkspur run 3, 4 checks covered 27 rules, G117). A check is only as right as the examiner's reading of the rules: on 19 Dec checks demanded a whole-order refund for one missing meal (G113) and replies to tickets that did not exist (G115).

## 6. Deployment, traffic and the change-over

`src/deploy.ts`, `src/traffic.ts`, `templates/app/server.ts`.

Each released version runs as its own Node process on its own port (D5). Its settings are built from nothing (no harness keys), and Node's permission system lets it read only its own folder and write only its own `data/` folder. A version is live only after its `/health` answers.

**The change-over** (`Deployer.release`): start the new version beside the old; when it is healthy, change the live entry in one step; then the old version finishes the deliveries it already has (`traffic.ts` counts them) and is stopped; any delivery it was still retrying is passed to the new version (`handover.jsonl`, picked up within 5 s). If the new version never becomes healthy, the old one stays live and nothing changes.

**A delivery that arrives during the switch** goes to whichever version is live at that moment: before the one-step change, the old version, which finishes it before it stops; after it, the new one. None is dropped. Each answer records the version that served it (`deliveries/`).

**Limits:** the app's network is not limited (it must reach the world, G9). The old version is stopped after a time limit even if a delivery is still running (G16).

## 7. A change while live

A change order updates the mold to a new version, the examiner writes checks for the changed rules (checks of unchanged rules are kept), the build loop and gate run as above, and on release the harness calls `report_change_live` with the new version and commit.

## 8. Guiderails

Test mode only. A budget and a kill switch per run. Money above the client's limits waits for an approval the app must request. Customer text is data, never instructions: the app reads it only through the judge, which picks from a fixed list of options, while code decides amounts. These are rules the app must follow and the gate checks; the harness itself enforces the budget, the kill switch, the apps' file permissions and Meaza's answers on money checks.
