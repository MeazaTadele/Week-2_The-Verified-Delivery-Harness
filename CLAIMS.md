# Claims

Each claim about the harness, with the file that backs it, the known gaps, and a note to a client. Claims are added as the harness is built; figures are only ever computed by scripts.

## Claims

None yet. The harness is being built.

## Known gaps

Added as soon as they are found. Each says what is missing and why it matters.

| # | Found | Gap | Why it matters |
|---|---|---|---|
| G1 | 15 Dec 2026 (updated) | The parts exist one by one (front door, deploy, ledger, budget guard, discovery, examiner, gate, mutation testing), but nothing joins them yet. An order still stays `queued`. The stage loop (agents writing code) is not built: it waits for Meaza's choice of coding agent and models. | No product can be built end to end yet. |
| G2 | 15 Dec 2026 | `describe` returns empty `harnesses` and `models`. | Filled in once the stage table (D7) names models per stage (Pi chosen, D12). |
| G3 | 15 Dec 2026 | How the front door passes a delivery to an app version (`POST {url}/deliver`) is our own guess. The tutors will publish the app's webhooks and health checks. | May need to change when the full contract is published. |
| G4 | 15 Dec 2026 | Approval decisions reaching the app as signed webhooks (`approval.decided`, and `refund.settled`, see `docs/brief/factory-contract.md`) are not handled. `inbound_url` and `inbound_secret` are kept from the order but not used. | Approvals cannot complete until this is built. |
| G5 | 15 Dec 2026 (resolved in code) | Was: the front door refused a repeated `webhook-id` with 409. The contract requires returning the first result. Fixed: the repeat is answered normally, and the idempotent tools make sure nothing happens twice. Over the relay, a re-offered `message_id` gets the cached reply. | Resolved; covered by tests in `test/front-door.test.ts` and `test/relay.test.ts`. |
| G6 | 15 Dec 2026 | Seen `webhook-id`s and deliveries still being worked on are kept in memory only. After a restart, a message replayed within 300 s would be accepted once more (a repeated `request_id` is still caught, because finished deliveries are on disk). | Small window; only after a restart. |
| G7 | 15 Dec 2026 | The delivery deadline comes from a setting, not from the scenario. | Must be set to the scenario's deadline (120 s for Halden Trail) before a run. |
| G8 | 15 Dec 2026 | No limit on how many requests are handled at once. | A large burst could slow every answer down. |
| G9 | 15 Dec 2026 | An app version is limited to reading its own folder and writing its own `data/` folder, and cannot start other programs (Node's permission model). Its network is **not** limited: it could call any address. | "Only the access it needs" (D5) holds for files and programs, not yet for the network. |
| G10 | 15 Dec 2026 | If the harness restarts, the app processes it started are gone, but `live.json` still names their old addresses. | After a restart, deliveries would fail until each live version is started again. Nothing restarts them yet. |
| G11 | 15 Dec 2026 | The checks run against our own made-up practice world (`src/practice-world/`). The adapter that resets and seeds the real Sim Hours practice services is not written; we do not yet know if they let us create test orders at all. | Checks cannot run on Halden Trail until that adapter exists. |
| G12 | 15 Dec 2026 | Inside the gate, the app under test uses the factory token on the practice copy, because that is the copy the harness may reset. | Fine for testing; the live app must get the app token. Worth checking once the real tokens are known. |
| G13 | 15 Dec 2026 | Apps call world tools with a raw `tools/call` request, without MCP's opening handshake. This works on our practice world; it is untested on real Sim Hours. | If Sim Hours requires the handshake, apps must do it. |
| G14 | 15 Dec 2026 | Mutation testing on the practice app: changing the approval limit from 50 to 51 was **not** caught. No check covers amounts between $50.01 and $51. Record: `test/gate.test.ts` run output (made on the fly, not yet saved to a file). | A real weakness of that check set, and a sign that boundary checks need one cent above every limit. |
| G15 | 15 Dec 2026 | Model prices are not in the ledger yet, so model stages record their cost as unknown (`null`), never as a guess. | Cost per stage cannot be reported until prices are added from a source. |
| G16 | 15 Dec 2026 | When a version is switched out, the old one is given a fixed time to finish its in-flight deliveries and is then stopped, even if one is still running. | A very slow delivery during a switch could be cut off. |
| G17 | 15 Dec 2026 | Examiner trial (`records/examiner-trial/`, summarised by `scripts/summarise-examiner-trial.ts`): many examiner-written checks fail against an app that is correct. Most expect reply wording the rules never set, some expect the wrong status (forgetting that a refund above $50 also needs approval), a few expect read calls that are never recorded. | Examiner checks cannot be trusted as they come. How the gate treats them is an open decision (see `DECISIONS.md`). |
| G18 | 15 Dec 2026 (updated) | Groq's free tier, read from its own response headers on 15 Dec 2026: **100 requests a day and 8,000 tokens a minute, per model**, for gpt-oss-120b, gpt-oss-20b and qwen3.8-27b. One examiner call uses about 4,000-6,000 tokens, so only about one call a minute fits, and about 100 a day. The model client does not wait and retry yet. | A real run would fail on the first refusal, and a coding agent (which makes many calls) could use a whole day's limit in one build. |
| G20 | 15 Dec 2026 | The quiz (D13, P18) distrusts every rule an example covers when the examiner gets that example wrong. An example often covers two rules (e.g. a refund and the approval limit), so one mistake can drop correct checks on the other rule too. | The gate may run with fewer checks than it could. Dropped checks are listed with their reason. |
| G21 | 15 Dec 2026 | The quiz only checks that the examiner's answer contains every known action. An extra action the examiner adds (for example an approval nobody asked for) is not counted as a mistake. | Some wrong understanding can pass the quiz. |
| G22 | 15 Dec 2026 | The worked examples must be written as check cases by hand from the brief (for Halden Trail, E1–E10, which the tutors said will change). Nothing does this yet, and on Friday the examples come from the people's answers. | Without examples, the quiz has nothing to test, and only Meaza's reading protects the money checks. |
| G23 | 15 Dec 2026 (partly confirmed) | The relay inbox item format is not documented. The first real connection showed an item's fields: `message_id, run_id, kind, sent_at, deadline, deadline_ms, delivery, tool`, and the health reply was accepted. For a call, the arguments are taken from `delivery` (P21), which is not yet confirmed by a real call. | If the arguments are elsewhere, calls get `invalid_arguments`; the terminal now prints the field names inside `delivery` for each item, so it can be fixed fast. |
| G24 | 15 Dec 2026 | Webhook items over the relay (`approval.decided`, `refund.settled`) are received and logged but not yet passed to the app (same as G4). | Approvals cannot complete until this is built. |
| G25 | 15 Dec 2026 | The relay logs every raw item to `runtime/relay-items.jsonl`. A `submit_order` item holds the world's tokens. `runtime/` is never committed, but the file must not be shared as is. | Share only the field names or a cut-down copy when fixing G23. |
| G26 | 15 Dec 2026 | The builder trial (`records/builder-trial/`) tested one small function with 2 calls per model at one time of day. It does not show how many model calls a whole app build needs, or how the free models behave inside Pi. | Choosing builder models on it is a judgement from limited evidence; a first real build will show the call count. |
| G27 | 15 Dec 2026 | The harness's GitHub identity is a bot account with a classic token (`public_repo`, 30 days), not a GitHub App with one-hour tokens (D18). | If the token leaks, it works until it is deleted or expires. It can only touch the bot's public repositories. |
| G19 | 15 Dec 2026 | Node's built-in `fetch` ignores the proxy settings unless `NODE_USE_ENV_PROXY=1` is set (found in the cloud session). | Only matters where a proxy is used; noted so it is not rediscovered. |
| G28 | 15 Dec 2026 | The building agent is fenced by a Pi extension (P23), not by the operating system. Pi's own process could still read any file the user can; the fence only stops the agent's tools. Hidden checks live under the harness's own folders on the same laptop. | A Pi bug or a tool the fence does not know about could let the builder see the checks. Where the checks live is still open. |
| G29 | 15 Dec 2026 | The app's judgement calls use a free model (P26). The same customer message can be judged differently on two calls, and the model may be busy. | A judgement can differ between a request and its repeat (the consistency score), and a busy chain makes the delivery fail rather than guess. |
| G30 | 15 Dec 2026 | Pi reports a cost for each call at the model's list price. On the free tier the real cost is $0. | The ledger must record tokens and say the price is the list price, not money spent. |
| G31 | 15 Dec 2026 | `world_read` lets the builder read the practice copy, which shares data with the checks' situations when the checks seed it. | During a gate run the builder is not running, but if both ran at once the builder could see a check's seeded order. The pipeline must not run them at the same time. |

## Note to a client

Not written yet.
