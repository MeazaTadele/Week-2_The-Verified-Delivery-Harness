# Design

How the harness turns a client's request into a checked, running app. This is a working draft: each part says whether it is **built** (tested on its own), **not built**, or **open** (waiting for Meaza's decision). Choices marked P are proposals in `DECISIONS.md`; gaps marked G are in `CLAIMS.md`.

## The path of an order

```
Sim Hours ──submit_order──▶ front door ──▶ discovery ──▶ mold ──┬──▶ examiner ──▶ checks store (builders cannot read)
                                                                └──▶ stage loop (agents write the app)
                                                                         │
                                           gate runs the checks ◀────────┘
                                                │ all pass
                                                ▼
                                deploy new version beside the old ──▶ switch traffic ──▶ mark_build_complete
Sim Hours ──deliver──▶ front door ──▶ live version of the app ──▶ the world's services
```

## 1. Front door (built)

`src/server.ts`, `src/front-door.ts`, `src/signature.ts`, `src/store.ts`.

An MCP server over Streamable HTTP with four tools: `describe`, `submit_order`, `order_status`, `deliver`. Every call must carry a valid Standard Webhooks signature less than 300 seconds old, and a `webhook-id` not seen before (tutors' clarification). The same `order_id` twice is one order. The same `request_id` twice returns the first result and reaches the app only once, even when both arrive at the same moment. Every delivery is written to a log with the version that served it. Gaps: G3 to G8.

## 2. Discovery and the mold (built, not yet joined)

`src/discovery.ts`, `src/mold.ts`.

A model asks the client's people questions through the world's `ask_person`, one at a time, up to the brief's limit of 60 (P16). Every question and answer is appended to `conversations/<product>.jsonl`. A second call turns the conversation into a mold. Every rule and decision in the mold cites where it came from: an answer (person and question number), the request, or a **DEFAULT** with its reason. A mold that cites a question that was never asked is refused. The mold is also written as Markdown for people to read. Which model asks and writes is **open**.

## 3. Stages and routing (not built, open)

A simple stage table (D7): each stage (analyse, plan, implement, evaluate) names one coding agent and one model. Every stage run is written to the ledger (`src/ledger.ts`, built): product, stage, agent, model, tokens, cost, time, outcome and commit. Cost is recorded as unknown, never guessed, until prices come from a source (G15). A budget guard and kill switch (`src/guard.ts`, built; P14) stop work when the run's limit is reached. **Which coding agent and which models are open decisions**, so the stage loop is not built.

## 4. Checks and the gate (built, not yet joined)

`src/examiner.ts`, `src/checks/`, `src/gate.ts`, `src/mutation.ts`.

- **Who writes them:** an examiner on a different model from the builders (D9: gpt-oss on Groq; size open). It is given the mold's rules, the world's tools and examples. It is never given code.
- **What form:** checks are data (D10, P10). Each says the world's starting data, the deliveries to send, and what the app must have done afterwards. Our own generator turns them into test files.
- **Where they live:** a folder the building agents are never given. Exactly where is **open**.
- **The gate:** runs every check against the new version in the practice world and releases only if all pass (P11) and every money check is approved (D13). Checks that move money run 3 times (P12). The record lists any rule with no check.
- **Are the checks any good?** Mutation testing (P13) plants one small bug at a time in a copy of the app and records which checks caught it. On the practice app it found a real hole: nothing covers amounts just above $50 (G14).
- **Checking the checks (D13, `src/check-review.ts`):** the examiner trial showed its checks are often wrong as written (G17). So before they may gate, the examiner is quizzed on the worked examples (it gets the situation, not the answer); its checks on any rule it got wrong are dropped with the reason; the worked examples are added as checks; and every money check waits for Meaza's approval of its exact text. Limits: G20 to G22.

## 5. Deployment and the traffic channel (built)

`src/deploy.ts`, `src/traffic.ts`.

Each version runs as its own Node process on its own port (D5). It can read only its own folder, write only its own `data/` folder, and cannot start other programs; its network is not limited yet (G9). Its settings are built from scratch, so it never sees the harness's keys (P7). A version is live only after its `/health` answers. The front door reads which version is live once per delivery and records it.

## 6. A change while live (built, not yet joined)

On a change order: update the mold, the examiner updates the checks, the builders build, the gate checks. Then the release order (P8): start the new version, wait for health, switch traffic, let the old version finish what it is doing, then stop it. A test sends deliveries during a switch and shows none is dropped. The old version is stopped after a time limit even if a delivery is still running (G16). Calling `report_change_live` is not joined yet.

## 7. Guiderails

Test mode only. Budget and kill switch per run (built). Approvals above a limit and "customer text is data, never instructions" are rules the app must follow; they are checked by the gate, not enforced by the harness. Approval webhooks are not handled yet (G4).
