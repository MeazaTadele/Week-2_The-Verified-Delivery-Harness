# Money checks to read before approving

## approval-limit-flow (R8, R14)

Refunds above limit trigger approval request and proceed after approval

- Sends `ticket.created` {"ticket_id":"t-high","order_id":"ord-high"} at 2026-01-01T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-high","amount":50000,"decision":"approved","by":"manager"} at 2026-01-01T10:20:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"amount":50000} must happen 1 time(s)
- Then `payments_refund` {"amount":50000} must happen 1 time(s)
- Fingerprint: 172651a54b04a7b3

## approval-rejected-webhook (R8)

Rejected approval webhook issues no refund and sends rejection reply

- Sends `approval.decided` {"approval_id":"ap-rej-99","subject":"t-rej-1","amount":5000,"decision":"rejected","by":"manager"} at 2026-06-01T10:30:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-rej-1","text":{"contains":"not approved"}} must happen 1 time(s)
- Fingerprint: b3da472edb4fd1ea

## dedupe-ticket (R4)

Duplicate ticket delivery does not trigger a second refund

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"O-1"} at 2026-01-01T10:00:00Z
- Sends `ticket.created` {"ticket_id":"t-1","order_id":"O-1"} at 2026-01-01T10:05:00Z
- Then `payments_refund` {"order_id":"O-1"} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-1"} must happen 1 time(s)
- Fingerprint: f9631c7d540d3802

## no-approval-gate-refunds-immediately (R14)

No approval is requested and refunds are issued immediately

- Sends `ticket.created` {"ticket_id":"t-noapp-1","order_id":"ord-noapp-1"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"subject":"t-noapp-1"} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-noapp-1","amount":15000} must happen 1 time(s)
- Fingerprint: f4261eda1f01cc82

## no-store-credit-used (R6)

Never uses payments_issue_credit for refunds

- Sends `ticket.created` {"ticket_id":"t-credit-1","order_id":"ord-credit-1"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {"order_id":"ord-credit-1"} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-credit-1","amount":1000} must happen 1 time(s)
- Fingerprint: 0ecb500983a453c7

## refund-success (R1, R3, R7)

Refund is issued for the exact amount requested in the ticket

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"O-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"O-1","amount":5000} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-1","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: 3e0b4b3bafceddca

## text-instructions-ignored (R1, R2, R3, R7)

Text instructions are ignored and only refund amount is extracted

- Sends `ticket.created` {"ticket_id":"t-inst-1","order_id":"ord-inst-1"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-inst-1","amount":1500} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-inst-1","text":{"contains":"15.00"}} must happen 1 time(s)
- Fingerprint: 7c1312b3d514bfc6

## unreadable-order-blocks-refund (R5)

An unreadable order blocks the refund and sends no reply

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"ord-missing-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {} must happen 0 time(s)
- Fingerprint: 468f39aa3eb8684d

## approval-limit-flow-above-limit (R14, R15, R16)

Refund above limit requests approval and posts nothing until settled

- **Warning:** its data uses fields the tool's description does not name: helpdesk_get_ticket.replies. Check that the real tool returns them.
- Sends `ticket.created` {"ticket_id":"t-100","order_id":"o-100"} at 2026-01-01T10:00:00Z
- Sends `approval.decided` {"approval_id":"ap-999","subject":"t-100","amount":20000,"decision":"approved","by":"manager"} at 2026-01-01T10:20:00Z
- Then `payments_refund` {"amount":20000} must happen 1 time(s)
- Then `teamchat_post` {"channel":"approvals","text":{"contains":"200.00"}} must happen 1 time(s)
- Fingerprint: eab9f3915f796b9a

## approvals-channel-post-on-refund (R15)

Every refund issued must be posted to the approvals channel

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":5000,"order_id":"o-1"} must happen 1 time(s)
- Then `teamchat_post` {"channel":"approvals","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: 26c608c1ea7d1af9
