# The free practice run: factory-contract-check

This runs the whole harness once against Sim Hours' free practice scenario. It uses **none** of the 3 graded Halden attempts. Do not start Halden Trail until this run ends cleanly.

## Before you start (once)

1. Open PowerShell in the repository folder (`C:\Users\meaza\desktop\trp2\week-2_The-Verified-Delivery-Harness`).
2. Get the latest code:
   ```
   git pull
   ```
3. Install the packages (Pi, the MCP library, zod). This is needed once after the pull, because Pi was added since your last install:
   ```
   npm install
   ```
4. Check the install works (no keys or internet needed); it should end with `fail 0`:
   ```
   npm test
   ```
5. Check `.env` has every name listed in `.env.example`: `SIMHOURS_RELAY_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`, `GITHUB_BOT_TOKEN`, `GITHUB_BOT_USER`. **`NVIDIA_API_KEY` matters most**: Pi writes the app with NVIDIA's Qwen4 first, and without the key Pi quits at once (C10). Do not paste the values anywhere else, and crop them out of screenshots.
6. In Sim Hours, check (without pressing Start) that **factory-contract-check** is offered under My agents → Endpoints → my-factory → Start run. If only Halden Trail is offered, stop: starting it uses a graded attempt.

## The run

1. Start the harness (leave this window open for the whole run):
   ```
   npm run relay
   ```
   Wait for `relay connected; waiting for items`.
2. In Sim Hours: **My agents → Endpoints → my-factory → Start run → factory-contract-check**. Not Halden Trail.
3. Watch the terminal. You should see, in order:
   - `order …: discovering / discovery` (questions to the people, about 2 minutes)
   - `testing / examiner` (the checks are written, then checked by the agreement filter: 5 to 10 minutes, because the slower NVIDIA model usually does it)
   - `testing / approval: waiting for Meaza to approve N money checks`
4. **Approve the money checks** in a **second** PowerShell window, in the same folder (the product id is printed in the waiting line):
   ```
   npm run approve -- <product_id>
   ```
   For each check it shows what it sets up and what must happen, and asks `y/n`. Read each one: approve it only if it matches what the client's people said. A check you refuse blocks the release, so say no only to a check that is wrong.
5. Back in the first window: `building / build`, then `testing / gate` for each build attempt (each takes 2 to 4 minutes; up to 4 attempts).
6. If a build passes the gate: `deploying`, then `live`. The harness has called `mark_build_complete` and the shift starts. Deliveries show as `item call deliver -> ok`.
7. The change order arrives during the shift: the same steps again, then `report_change_live`. If new money checks wait, approve them the same way.
8. When the run closes in Sim Hours, open its **Debrief**.

## Send me afterwards

- The Debrief page (screenshot).
- The terminal's lines (copy the text; there are no keys in them).
- These files from the `runtime` folder (they hold no keys): `runtime/products/<product_id>/world-tools.json`, `runtime/conversations/`, and `runtime/gate/`.
- Do **not** send `runtime/relay-items.jsonl` or `runtime/orders*`: they can hold the world's tokens.

## If something goes wrong

- **The order ends `failed`**: the terminal's last `failed` line says why. Leave the run to close, then send me the lines.
- **Stop everything at once**: create an empty file named `KILL` in the `runtime` folder (the kill switch), or press Ctrl+C.
- **Closing the laptop or stopping the harness stops the running app** (gap G40). Keep it open until the run closes.
- **Gemini says "exceeded your current quota"**: the harness moves to the next model by itself. The free quotas reset each day.
