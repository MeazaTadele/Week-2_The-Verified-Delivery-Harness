# Clarifications from the tutors

Answers from the Lead Tutor in the program's Slack channel `#all-week-2`, transcribed from screenshots Meaza shared on 15 Dec 2026. Trainees' questions are summarised; the tutor's answers are copied word for word. Times are as shown on the screenshots (local time of the phone).

**Where the brief and these answers disagree, these answers are newer and win.** The biggest change: calls to the front door are signed with Standard Webhooks, not with the `X-SimHours-Signature` header and bearer token the brief describes.

## Thread 1: questions on the brief (asked 14 Dec, 4:15 PM)

A trainee asked: (1) what "scored beside a run of the same shift by a general-purpose agent" means; (2) whether Week 2 builds on Week 1's repository; (3) whether Sim Hours could share the full data contracts early, to test locally; (4) whether the harness must be deployed, and who deploys it.

Lead Tutor, 14 Dec, 4:43 PM:

1. Each scenario is also played by a general-purpose agent with the same people and tools but no app. Your score is compared with that run, so your app has to beat it.
2. No, start a new harness repository. Your harness creates a repository for each product it builds. You may reuse your Week 1 plugin to route models inside each stage, but you don't have to
3. We'll share it here
4. Yes, for Wednesday and friday your front door must be reachable at a public https address (a server, or your machine behind a tunnel such as Cloudflare Tunnel or ngrok). For the sandbox run (Final 2) you submit a container image and Sim Hours runs it for you.

## Thread 1, continued: blockers before the contract check (asked 14 Dec, 6:18 PM)

A trainee asked: (1) the exact HMAC input string and hash; (2) what the bearer token is; (3) how fresh "fresh" is; (4) which MCP transport, and the tools' JSON schemas; (5) what the contract-check scenario calls, in what order, with what fixtures for `deliver`.

Lead Tutor, 14 Dec, 7:24 PM:

1. Signing uses Standard Webhooks: headers `webhook-id`, `webhook-timestamp` (Unix seconds) and `webhook-signature: v1,<base64 HMAC-SHA256>` over `"{webhook-id}.{webhook-timestamp}.{raw request body}"`, keyed with your `whsec_…` registration secret (base64-decode the part after `whsec_`). Any Standard Webhooks library verifies it.
2. There's no bearer token on calls to your harness; the signature is the authentication. You use the factory and app tokens as bearer tokens when your harness and app call the world.
3. Reject timestamps more than 300 s off your clock, and repeated `webhook-id`s.
4. MCP over Streamable HTTP. We'll share the full contract with JSON schemas, including the world fields the brief leaves out (`webhook_secret`, `inbound_url`, `inbound_secret`), the app's webhooks and health checks.
5. The contract check calls every tool, repeats one delivery and one event, and sends a change order. It isn't live yet; we'll announce it with the Harness registration.

## Thread 1, continued: blockers before `mark_build_complete` (asked 14 Dec, 7:53 PM)

A trainee asked twelve questions: (1) schemas for `ticket.created`, `approval.decided` and `schedule.*` payloads, and where the scenario's brief is read from; (2) argument schemas for every scenario service, error bodies, and the shape of "out of stock"; (3) whether `payments_label` moves money or the $8 is only subtracted; (4) on E3, whether credit or exchange is made at once or only offered; (5) on E4, whether the first delivery is only the replacement; (6) the rejected-approval path; (7) what a "routine" ticket is for the 70% measure; (8) help-desk 503 retries: which calls, how many, what backoff; (9) the idempotency key format; (10) whether day 45 is inside the holiday window; (11) which policy applies to a ticket opened under v1 whose approval arrives after v2 is live; (12) whether "$150 exactly does not wait" still holds.

Lead Tutor, 15 Dec (about 10:43 on the screenshot):

> The Halden Trail scenario isn't open in Sim Hours yet, and the worked example in the brief will be updated before it opens; we'll post here when both are ready. Some of your questions (the $8 label, the exchange and replacement steps, the holiday window) depend on that update, so please hold off building those parts. What won't change: tickets arrive at deliver with an id you use to read the full ticket, approval decisions reach your app as signed webhooks, view gives you the brief and the people, every tool's argument schema comes from the world's tools/list, and rules such as retries and what counts as routine are things to find out by asking the client's people.

## Separate thread: where to register the harness (asked 15 Dec, 3:24 PM)

A trainee said the My agents page shows only Name and Description, with the note "Sim Hours never calls it", and no field for an address.

Lead Tutor, 3:42 PM:

> There are some changes in sim hours that are not yet released to prod. We'll announce once they are deployed to prod.

## Announcement in `#all-announcement` (program staff, 15 Dec, 12:53 PM)

"A few answers to questions that came up in Week 1 and this week (Week 2):"

- Times: every Week 2 deadline is 23:00 Addis time (20:00 UTC). If tenx shows a different time, tell us in #all-tenx-support.
- Where to ask: grading and feedback in #all-grading-queries, everything else about tenx in #all-tenx-support. One channel per question helps us answer faster.
- Files: attach calculation sheets and other evidence as files in your submission. The grader can't open links inside documents.
- Sim Hours: if it goes down close to a deadline, we'll post in #all-announcement and say what happens to the deadline. Please add to that thread rather than posting in other channels.
- Hosting: your harness can run anywhere, including your own laptop. Register it with the HTTPS transport if it has a public https address, or with the Relay transport, where it connects out to Sim Hours and needs no public address. Either way, keep personal credentials out of it.
- Models: Sim Hours gives your harness no model in the Halden Trail run or the Friday run, so use your own keys. Free model tiers are enough to finish, and cost per delivery isn't scored in those runs.
- Interim front door: a model answering each delivery directly is fine for Wednesday. Results scores the outcomes in the world, so it can still score 5 if nearly every decision is right, no money moves twice, and decisions after the change order follow the new policy.
- GitHub identity: the harness creates repos under its own identity. A GitHub App is one way, and a separate bot account with its own token works too, as long as it isn't your personal account.
- Runs: you can do up to three Sim Hours runs and mark the one you want graded.

## Thread in `#all-tenx-support` (asked 15 Dec, 2:27 PM)

A trainee asked: (1) if a run crashes or fails before it closes, does it still count as one of the 3 runs? (2) if someone uses the "model answers directly" option on Wednesday and builds no app, do they still need a Halden Trail product repo for the final code submission?

Program staff answer:

> 1. Yes. The limit is on starting runs (up to 3 per scenario), so a run that crashes before it closes still uses one. Mark the one you want graded; otherwise your last closed run counts.
> 2. Yes. Answering directly is fine for Wednesday's run, but you'll still need the harness to build the Halden Trail repo before Final submission.

## Announcement in `#all-week-2` (program staff, 15 Dec, 2:59 PM)

> The Week 2 interim is live: the Halden Trail run, due Wednesday Dec 16 at 23:00 Addis time (20:00 UTC).
>
> Here's what to do:
> 1. Register your harness in Sim Hours under My agents → Endpoints, with the contract factory and either HTTPS (a public https address) or Relay (no public address needed). Save the signing secret or relay key, because it's shown only once.
> 2. Press Check health, then Check contract.
> 3. Run the Factory contract check scenario. It calls every tool of your harness once and doesn't use a graded attempt.
> 4. Open "TRP2 Week 2 Interim: The Halden Trail Run" on tenx and play Halden Trail from order to close. You get up to 3 runs. Mark the one you want graded, or your last closed run counts.
> 5. After your run, Parrot interviews you: follow one delivery end to end, and say what happened in your harness when the change order arrived.
>
> The Week 2 brief has the Factory contract and the whole Halden Trail example solved, so start there. Friday's scenario opens Friday at 09:00 Addis time (06:00 UTC).

## Thread in `#all-week-2` (asked 15 Dec, about 3:03 PM)

A trainee asked for the data contracts: the tools' JSON schemas beyond the field names in the brief's table, and every other interaction between the MCP and Sim Hours.

Lead Tutor:

> The full contract is now in Sim Hours: Practice → Help → **Factory contract v1 & schema guide** (simhours.10academy.org/practice/help/factory-contract). It has the transport and signing, every harness tool's input and output, the world tools including the full `mark_build_complete` release JSON, the delivery payloads, the webhook envelopes for `approval.decided` and `refund.settled`, the Relay transport and the grading axes. For the exact JSON Schema of each tool, call `tools/list` on `world.mcp_url` with the `factory_token` (build tools and the practice services) or the `app_token` (live services) from `submit_order`. The `factory-contract-check` scenario is also live, so you can test your harness end to end from My agents → Endpoints before your graded run.

The contract page is saved word for word in `factory-contract.md` (pasted by Meaza, 15 Dec 2026).

## Lead tutor announcement, #all-announcement, 15 Dec 2026 (15:35)

Copied word for word from Meaza's screenshot:

> @channel, some updates below
>
> 1. The Halden Trail scenario is open
> 2. The full contract and the tool schemas are in Practice → Help → Factory contract v1 & schema guide (simhours.10academy.org/practice/help/factory-contract).
> 3. You don't need a public https address. Register with the Relay transport and your harness connects out to Sim Hours.
> 4. A retry of deliver or submit_order re-sends the same webhook-id with a new timestamp and signature. Don't reject it. Treat it as a duplicate, don't act twice, and return the first result.

**What it confirms for us:** point 3 matches D15 (Relay). Point 4 matches the fix in commit `14509dc` (P4 superseded, G5 resolved): a repeated webhook-id gets the first result. Point 1: Halden Trail is open, so the graded runs can start once the contract check passes.

## 15 Dec 2026, evening: where the free contract-check run starts (Slack #all-tenx-support)

A trainee asked: their relay endpoint (factory@1.0.0) is healthy and passes Check contract 9/9, but the endpoint's "Scenario or assignment" dropdown lists only "Halden Trail returns desk (3/3)", and Play shows no practice scenarios. How do they start the free factory-contract-check run without using a Halden attempt?

A tutor answered (word for word): "You start it from **My agents → Endpoints**. Open your endpoint, start a run there, and pick **factory-contract-check**. This one is for your actual run"

Our own read-only check the same evening (`my_agent_scenarios`): Meaza's account lists only the assignment `halden-trail` (3 of 3 attempts left) and **no practice scenarios**, the same as in the question. The answer does not say why the scenario is missing from the dropdown. **Unresolved:** until factory-contract-check appears in the dropdown, any run started there uses a Halden attempt.

## What this changes for us (our reading, not the tutors' words)

- The front door verifies **Standard Webhooks** signatures (`webhook-id`, `webhook-timestamp`, `webhook-signature`), rejects timestamps more than 300 s off and repeated `webhook-id`s, and expects no bearer token.
- The transport is **MCP over Streamable HTTP**.
- **Approval decisions reach the app as signed webhooks**, not only as `deliver` calls as the brief says. The world gives `inbound_url` and `inbound_secret` (meaning not yet published). Wait for the full contract before building this part.
- A `ticket.created` delivery carries an id; the app reads the full ticket itself (for example with `helpdesk_get_ticket`).
- Tool argument schemas come from the world's MCP `tools/list`, so the harness and the app should read them at run time rather than hard-code them.
- **Hosting (15 Dec announcement):** besides an https address, a harness can register with a **Relay transport**: it connects out to Sim Hours and needs no public address, so no tunnel. How Relay works is not published yet.
- **Models (15 Dec announcement):** in the Halden Trail and Friday runs Sim Hours gives **no** model; the harness uses our own keys, and cost per delivery is not scored there. (The sandbox run, Final 2, still uses `SIMHOURS_MODEL_*`.)
- **Wednesday (15 Dec announcement and thread):** a model answering each delivery directly is allowed and can still score 5 on Results, but the harness must still build the Halden Trail repository before the final submission.
- **Runs:** a run that crashes still uses one of the 3. So the contract check (unlimited) should be passed before the first real run.
- **Evidence:** attach files to submissions; the grader cannot open links inside documents.
- **GitHub identity:** a GitHub App, or a separate bot account with its own token, but never the personal account.
- **Released 15 Dec afternoon:** harness registration (My agents → Endpoints), Check health, Check contract, the `factory-contract-check` scenario (no graded attempt used), the Halden Trail interim run, and the full contract page. The items below marked not available are now out.
- **Not available yet (before 15 Dec afternoon):** Harness registration, the contract check, the Halden Trail scenario, and the full contract with JSON schemas. The Halden Trail worked example will change; do not build on the $8 label, the exchange and replacement steps, or the holiday window until it does.
