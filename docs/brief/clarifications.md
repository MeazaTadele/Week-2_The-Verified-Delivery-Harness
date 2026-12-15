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

## What this changes for us (our reading, not the tutors' words)

- The front door verifies **Standard Webhooks** signatures (`webhook-id`, `webhook-timestamp`, `webhook-signature`), rejects timestamps more than 300 s off and repeated `webhook-id`s, and expects no bearer token.
- The transport is **MCP over Streamable HTTP**.
- **Approval decisions reach the app as signed webhooks**, not only as `deliver` calls as the brief says. The world gives `inbound_url` and `inbound_secret` (meaning not yet published). Wait for the full contract before building this part.
- A `ticket.created` delivery carries an id; the app reads the full ticket itself (for example with `helpdesk_get_ticket`).
- Tool argument schemas come from the world's MCP `tools/list`, so the harness and the app should read them at run time rather than hard-code them.
- **Not available yet:** Harness registration, the contract check, the Halden Trail scenario, and the full contract with JSON schemas. The Halden Trail worked example will change; do not build on the $8 label, the exchange and replacement steps, or the holiday window until it does.
