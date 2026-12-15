# Context: where the project stands

Read this first, then `DECISIONS.md` and `docs/brief/`. Keep it up to date when something changes. Last updated: 15 Dec 2026.

## What the project is

Meaza's TRP2 Week 2 challenge (10 Academy): a delivery harness that takes a client's request from a conversation to a running, checked app, with agents writing the code, and then serves the app's live traffic and ships changes while it runs. Sim Hours plays the client. The full brief, the submission rubrics and the tutors' clarifications are in [`docs/brief/`](brief/).

## Deadlines (from the brief; check Tenx and Slack for changes)

| Submission | Due |
|---|---|
| Interim: the Halden Trail run | Wednesday 16 Dec 2026, 20:00 UTC (the scenario is not open yet, so this may move) |
| Final 1: Friday's scenario run | Saturday 19 Dec 2026, 20:00 UTC (scenario opens Friday 06:00 UTC) |
| Final 2: the sandbox run | Saturday 19 Dec 2026, 20:00 UTC |
| Final 3: the code | Saturday 19 Dec 2026, 20:00 UTC |

The dates are worked out from the weekdays in the brief; they are not written in it.

Friday-product commits dated before Friday 06:00 UTC score 1 on Build and traceability, so nothing of Friday's product can be prepared in advance.

## Decisions so far

See [`DECISIONS.md`](../DECISIONS.md) for options and reasons. In short:

- The harness's coding agents write the apps (D1).
- TypeScript on Node (D2), in this repository (D3).
- The harness runs on Meaza's laptop behind an https tunnel; test the tunnel early (D4).
- One Node process per released version; each app gets only the access it needs (D5).
- The harness's GitHub identity is a GitHub App on a free organization (D6).
- Stages are routed by a simple table, one coding agent and model per stage, each with a reason (D7).
- The checks are written after discovery and before the build, by a separate examiner (D8) using a free `gpt-oss` model on Groq (D9). The checks are data cases, turned into executable tests by our own code (D10).

## What is not available yet (as of 15 Dec 2026)

From the Lead Tutor (see `docs/brief/clarifications.md`):

- Harness registration in Sim Hours (the My agents page has no address field yet).
- The contract-check scenario.
- The Halden Trail scenario.
- The full Factory contract with JSON schemas, including the world fields `webhook_secret`, `inbound_url` and `inbound_secret`, the app's webhooks and health checks.
- The updated Halden Trail worked example. Until it comes, do not build the $8 label, the exchange and replacement steps or the holiday window.

## What is known and stable

- Front door: MCP over Streamable HTTP, public https address.
- Calls are signed with Standard Webhooks: `webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256>` over `{id}.{timestamp}.{raw body}`, keyed with the base64-decoded part of the `whsec_…` secret. Reject timestamps more than 300 s off and repeated `webhook-id`s. No bearer token on calls to the harness.
- The harness and the app call the world with the factory and app tokens as bearer tokens.
- Tool argument schemas come from the world's `tools/list`.
- A `ticket.created` delivery carries an id; the app reads the full ticket itself.
- Approval decisions reach the app as signed webhooks.
- `view` gives the scenario's brief and its people.

## Tools available

- **In the Claude Code cloud session** (not on the laptop): model access through a proxy for Groq, Google Gemini, NVIDIA, OpenRouter and OpenCode, and the Sim Hours MCP (authoring and own-agent tools). The cloud session cannot serve the front door: it has no public address and stops when idle.
- **On the laptop:** where the harness runs. Model keys there are Meaza's own free-tier keys (never committed).
- **From Sim Hours during a run:** possibly a `model_gateway` in `submit_order` (a metered model service with a budget), and in Final 2 the `SIMHOURS_MODEL_*` addresses and key.

## Where to start

1. **Built (15 Dec 2026):** Front door skeleton: MCP over Streamable HTTP with `describe`, `submit_order`, `order_status` and `deliver`; Standard Webhooks signature check; same `order_id` / `request_id` / `webhook-id` protection; a log of every delivery. This does not depend on anything that is still missing. Code in `src/`, tests in `test/`, how to run it in `README.md`, gaps in `CLAIMS.md`, choices to confirm in `DECISIONS.md` (P1–P6).
2. **Built while Meaza was away (15 Dec 2026), each part tested on its own, not yet joined together:** deploy manager with blue-green switch (`src/deploy.ts`, `src/traffic.ts`); ledger and budget guard (`src/ledger.ts`, `src/guard.ts`); a made-up practice world for testing (`src/practice-world/`); checks as data, the test generator, the gate and mutation testing (`src/checks/`, `src/gate.ts`, `src/mutation.ts`); discovery and the mold (`src/discovery.ts`, `src/mold.ts`); the examiner (`src/examiner.ts`) and its trial (`scripts/examiner-trial.ts`, results in `records/examiner-trial/`). All choices made here are proposals P7–P17 in `DECISIONS.md`. The design is in `DESIGN.md`. Gaps G9–G19 are in `CLAIMS.md`.
3. **Needs Meaza:** confirm or change P1–P17; decide the open decisions (coding agent, models, examiner size, checks location, how the gate treats examiner checks); run it on the laptop behind a tunnel; set up the GitHub organization and App.
4. **Not built, on purpose:** the stage loop (agents writing code), because it depends on the coding-agent and model decisions; the adapter for the real Sim Hours practice services; approval webhooks.
5. When the tutors publish the full contract, check everything against it. Then register and run the contract check.

The step-by-step plan and the checklist of what the harness must satisfy are kept outside the repository, as a private page on Meaza's claude.ai account: https://claude.ai/artifact/S5SDbUxNUmvFaXjGq5Mdt2 (Meaza's preference: only deliverables in the repository).
A plain-English study guide to each built part, with likely interview questions, is also kept there: https://claude.ai/artifact/SxsN8345cb1KBDqn6jn4gB
