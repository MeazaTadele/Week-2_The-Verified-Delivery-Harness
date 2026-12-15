# The Verified Delivery Harness

Meaza's TRP2 Week 2 project: a delivery harness that takes a client's order through an MCP front door, has coding agents build the app, and serves the app's live traffic. The brief is in [`docs/brief/`](docs/brief/); where the project stands is in [`docs/CONTEXT.md`](docs/CONTEXT.md); every decision is in [`DECISIONS.md`](DECISIONS.md).

**Status (15 Dec 2026):** only the front door is built. Orders are received and wait in `queued`; discovery, the build stages, the checks and deployment are not built yet.

## Run it

Needs Node 22.19 or later.

```bash
npm install
```

The front door needs the registration secret Sim Hours shows when the harness is registered. Until then, make a test secret:

```bash
node scripts/new-secret.ts
```

Put it in a file named `.env` in this folder (never committed):

```
SIMHOURS_WEBHOOK_SECRET=whsec_...
```

Start the front door (listens on port 8787 unless `PORT` is set):

```bash
npm start
```

Call it the way Sim Hours will, with signed requests:

```bash
SIMHOURS_WEBHOOK_SECRET=whsec_... node scripts/call.ts http://localhost:8787/mcp describe
```

Run the tests:

```bash
npm test
```

### Through the Sim Hours relay (D15, used on the laptop)

1. In Sim Hours: My agents, Endpoints, New endpoint, contract `factory@1.0.0`, transport **Relay**. Copy the `swrelay.v1.…` key it shows once.
2. Put it in `.env` (never committed): `SIMHOURS_RELAY_KEY=swrelay.v1.…`
3. Start the harness:

```bash
npm run relay
```

4. In Sim Hours press **Check health**, then **Check contract**.

The relay saves its tool list to `runtime/relay-tools.json` and every item it receives to `runtime/relay-items.jsonl` (these may hold tokens: never commit or paste them whole).

## Settings

| Variable | Meaning | Default |
|---|---|---|
| `SIMHOURS_WEBHOOK_SECRET` | The `whsec_…` registration secret (HTTPS transport only) | required for `npm start` |
| `SIMHOURS_RELAY_KEY` | The `swrelay.v1.…` relay key | required for `npm run relay` |
| `SIMHOURS_RELAY_URL` | The relay address | `https://simhours.10academy.org/api/mcp/relay` |
| `PORT` | Port to listen on | 8787 |
| `DATA_DIR` | Where orders and deliveries are kept | `runtime/` (not committed) |
| `DELIVER_DEADLINE_SECONDS` | The scenario's deadline per delivery | 60 (Halden Trail says 120) |
| `HARNESS_REPO_URL` | Reported by `describe` | this repository |

## What is here

| File | What it does |
|---|---|
| `src/server.ts` | The web server: `POST /mcp` (signed calls only), `GET /health` |
| `src/relay.ts` | The Relay transport: asks Sim Hours for the next item, acknowledges it, runs it, replies |
| `src/signature.ts` | Checks the Standard Webhooks signature, refuses calls more than 300 s off |
| `src/store.ts` | Remembers orders, the first answer to each delivery, live versions and seen message ids, on disk |
| `src/front-door.ts` | The four tools: `describe`, `submit_order`, `order_status`, `deliver` |
| `scripts/call.ts` | A test caller that signs requests like Sim Hours |
| `scripts/new-secret.ts` | Makes a test secret |
| `test/` | Tests for the signature check and the four tools |

## Code from others

- [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) 1.32.2: the MCP server and client, and the Streamable HTTP transport.
- [`zod`](https://zod.dev) 4.6.7: describes and checks the tools' inputs.
- [`standardwebhooks`](https://github.com/standard-webhooks/standard-webhooks) 1.4.2: used only in tests and the test caller, to sign requests with the official implementation. The signature check in `src/signature.ts` is our own, and the tests show it agrees with the official one.

Everything in `src/`, `scripts/` and `test/` is written for this project.
