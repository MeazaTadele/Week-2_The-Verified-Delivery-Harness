# The Verified Delivery Harness

Meaza's TRP2 Week 2 project (10 Academy). A delivery harness that takes a client's request from a conversation to a running, checked app: it asks the client's people what they need, writes the rules down (the mold), has a coding agent (Pi) write the app, tests every build against hidden checks before release, serves the app's live traffic, and ships changes while it runs. Sim Hours plays the client.

- How it works, and where each part stops holding: [`DESIGN.md`](DESIGN.md)
- Every decision, with the options and who chose: [`DECISIONS.md`](DECISIONS.md)
- Every claim and every known gap, each with the file behind it: [`CLAIMS.md`](CLAIMS.md)
- The brief: [`docs/brief/`](docs/brief/)

**Status (19 Dec 2026):** every stage is built and joined: relay, discovery, mold, product repository and issues, examiner and gate, build loop, deployment with traffic switch, change orders, run records. The tests pass (`npm test`). It ran the Halden Trail interim and the Larkspur Pantry final in Sim Hours; the results are in the files below.

## The records (made by `npm run export-records`, nothing typed by hand)

| File or folder | What it holds |
|---|---|
| `conversations/` | Every discovery question and answer, per product |
| `molds/<run>/` | Each product's mold (rules, decisions, sources) per mold version |
| `checks/<run>/<product>/` | The checks of that run: hidden and visible, the examiner's rejections with reasons, Meaza's answers |
| `CHECKS.md` | For every rule: the checks that cover it and their last gate result; the rules with no check |
| `gate/<run>/<product>/` | Every gate record: each build tried, which checks passed |
| `ledger/` | One line per stage run: model, tokens, seconds, outcome |
| `deliveries/` | Each delivery answered: version that served it, status, times |
| `RELEASES.md` | Each release: product, version, commit, run |
| `RESULTS.md` | Time and tokens per stage, per accepted change and per delivery; each model switch and its effect |

## Run it

Needs Node 22.19 or later, on the laptop that runs the harness.

```bash
npm install
```

Put the settings in a file named `.env` in this folder. It is never committed.

| Variable | Meaning |
|---|---|
| `SIMHOURS_RELAY_KEY` | The `swrelay.v1.…` key from the Sim Hours endpoint (transport: Relay) |
| `GEMINI_API_KEY`, `NVIDIA_API_KEY` | Free-tier model keys (discovery, examiner, judge, builder) |
| `OPENROUTER_API_KEY` | Optional paid builder key (DeepSeek through OpenRouter) |
| `GITHUB_BOT_TOKEN` | The harness's own GitHub bot account, which makes the product repositories |
| `BUILDER_CHAIN` | Optional: the builder's models in order, comma-separated |
| `MAX_QUESTIONS`, `DISCOVERY_MINUTES` | Discovery limits (defaults 20 and 8) |
| `DATA_DIR` | The runtime folder (default `runtime/`, never committed) |

Start the harness. It connects out to Sim Hours and restarts itself if it stops:

```bash
npm run relay:auto
```

In Sim Hours, press **Check health**, then start a run. When the log says money checks are waiting, read the file it names and answer each one:

```bash
npm run approve -- <product id>
```

Restart an order in the same run (after a failure or an outage):

```bash
RETRY_ORDER=<order id> npm run relay:auto
```

After the runs, write the records into this repository (only the runs named):

```bash
npm run export-records -- --run <run id>
```

Run the tests:

```bash
npm test
```

## Where the code is

| Path | What it does |
|---|---|
| `src/relay.ts`, `src/front-door.ts`, `src/store.ts` | The relay to Sim Hours and the four contract tools; orders and deliveries on disk |
| `src/harness.ts` | Puts it together; the model chains for each stage |
| `src/pipeline.ts` | One order from start to release |
| `src/discovery.ts`, `src/mold.ts` | Asking the client's people; the mold |
| `src/product-home.ts` | Product repositories, issues and commits under the bot's identity |
| `src/examiner.ts`, `src/agreement.ts`, `src/check-review.ts` | Writing, filtering and approving the checks |
| `src/checks/`, `src/stand-in-world.ts`, `src/gate.ts`, `src/mutation.ts` | Running checks and the gate |
| `src/builder.ts`, `src/build-loop.ts`, `src/practice-run.ts`, `src/feedback.ts` | Pi builds the app, a practice run, feedback by rule |
| `src/deploy.ts`, `src/traffic.ts` | Versions as processes, the traffic switch, draining and hand-over |
| `src/judge.ts`, `src/llm.ts`, `src/ledger.ts`, `src/guard.ts` | The judge service, model calls and fallback, the ledger, budget and kill switch |
| `templates/app/` | The app template Pi fills in (it writes only `product.ts`) |
| `scripts/` | `relay-forever`, `approve-checks`, `export-records` and test helpers |
| `test/` | The tests |

## Code from others

- [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk): the MCP client and server.
- [`zod`](https://zod.dev): describes and checks data shapes.
- [`standardwebhooks`](https://github.com/standard-webhooks/standard-webhooks): used only in tests, to sign requests with the official implementation.
- [Pi coding agent](https://www.npmjs.com/package/@earendil-works/pi-coding-agent): the coding agent that writes each app.

Everything in `src/`, `scripts/`, `templates/` and `test/` is written for this project.
