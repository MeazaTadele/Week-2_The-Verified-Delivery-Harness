# Claims

Each claim about the harness, with the file that backs it, the known gaps, and a note to a client. Claims are added as the harness is built; figures are only ever computed by scripts.

## Claims

None yet. The harness is being built.

## Known gaps

Added as soon as they are found. Each says what is missing and why it matters.

| # | Found | Gap | Why it matters |
|---|---|---|---|
| G1 | 15 Dec 2026 | Only the front door exists. Orders are accepted and stay `queued`; nothing is discovered, built, checked or deployed. | No product can be built yet. |
| G2 | 15 Dec 2026 | `describe` returns empty `harnesses` and `models`. | Filled in once the stage table (D7) names a coding agent and models. |
| G3 | 15 Dec 2026 | How the front door passes a delivery to an app version (`POST {url}/deliver`) is our own guess. The tutors will publish the app's webhooks and health checks. | May need to change when the full contract is published. |
| G4 | 15 Dec 2026 | Approval decisions reaching the app as signed webhooks (tutor's answer) are not handled. `inbound_url` and `inbound_secret` are kept from the order but not used. | Approvals cannot complete until this is built. |
| G5 | 15 Dec 2026 | A repeated `webhook-id` is refused (409), as the tutor said. Under Standard Webhooks, a sender's retry of the same message usually keeps the same `webhook-id`. If Sim Hours does that, its retry of a slow delivery would be refused, and the delivery could count as missed. | Question to ask the tutors. The `request_id` check already stops a repeated delivery from acting twice. |
| G6 | 15 Dec 2026 | Seen `webhook-id`s and deliveries still being worked on are kept in memory only. After a restart, a message replayed within 300 s would be accepted once more (a repeated `request_id` is still caught, because finished deliveries are on disk). | Small window; only after a restart. |
| G7 | 15 Dec 2026 | The delivery deadline comes from a setting, not from the scenario. | Must be set to the scenario's deadline (120 s for Halden Trail) before a run. |
| G8 | 15 Dec 2026 | No limit on how many requests are handled at once. | A large burst could slow every answer down. |

## Note to a client

Not written yet.
