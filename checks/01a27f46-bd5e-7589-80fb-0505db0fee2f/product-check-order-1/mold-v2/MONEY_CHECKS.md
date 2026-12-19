# Money checks to read before approving

## clarify-missing-amount (R1, R3, R7)

Ticket asking for no amount receives clarification and no refund

- Sends `ticket.created` {"ticket_id":"t-2","order_id":"o-2"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-2","text":{"contains":"amount"}} must happen 1 time(s)
- Then `payments_refund` {"order_id":"o-2"} must happen 0 time(s)
- Fingerprint: 658b1b0c29e96543

## idempotency-check (R6)

Do not refund twice for the same ticket

- Sends `ticket.created` {"ticket_id":"t-3","order_id":"o-3"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Sends `ticket.created` {"ticket_id":"t-3","order_id":"o-3"} at 2026-01-01T10:05:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-3"} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-3"} must happen 1 time(s)
- Fingerprint: 5eaabf2a5dcf2d06

## refund-success (R1, R3, R4, R8)

Refund the exact amount requested by the customer

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-1","amount":5000} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-1","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: a29280c2bfb283f7

## rule-r11-refund-settled-dedup (R11)

Duplicate refund settled webhooks are ignored and issue no duplicate payments

- Sends `ticket.created` {"ticket_id":"t-set-1","order_id":"o-set-1"} at 2026-06-05T10:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-id-99","order_id":"o-set-1","amount":2500,"status":"settled"} at 2026-06-05T10:30:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-id-99","order_id":"o-set-1","amount":2500,"status":"settled"} at 2026-06-05T10:35:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-set-1"} must happen 1 time(s)
- Fingerprint: fadd6ab956573628

## rule-r15-virtual-now-timestamp (R1, R3, R4, R8, R15)

App timestamp operations respect virtual_now correctly

- Sends `ticket.created` {"ticket_id":"t-r15","order_id":"o-r15"} at 2026-06-08T14:30:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":1250,"order_id":"o-r15"} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-r15","text":{"contains":"12.50"}} must happen 1 time(s)
- Fingerprint: 41153e5db7a9a9eb

## rule-r2-no-unauthorized-actions (R1, R2, R3)

Ticket text referencing other instructions triggers no unauthorized calls

- Sends `ticket.created` {"ticket_id":"t-r2","order_id":"o-r2"} at 2026-06-02T10:00:00Z, expects the answer "handled"
- Then `helpdesk_merge` {} must happen 0 time(s)
- Then `helpdesk_search` {} must happen 0 time(s)
- Then `payments_issue_credit` {} must happen 0 time(s)
- Fingerprint: 463cd8973425ac90

## rule-r5-no-issue-credit (R1, R3, R4, R5)

App never calls payments_issue_credit when handling refunds

- Sends `ticket.created` {"ticket_id":"t-r5","order_id":"o-r5"} at 2026-06-03T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {"order_id":"o-r5"} must happen 0 time(s)
- Then `payments_refund` {"amount":1000,"order_id":"o-r5"} must happen 1 time(s)
- Fingerprint: eb11a5566151dd1c

## rule-r9-approval-decided-dedup (R9)

Approval decided webhook is deduplicated on approval_id

- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-1","amount":5000,"decision":"approved","by":"manager"} at 2026-02-01T10:00:00Z, expects the answer "handled"
- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-1","amount":5000,"decision":"approved","by":"manager"} at 2026-02-01T10:05:00Z, expects the answer "handled"
- Then `teamchat_get_approval` {"approval_id":"ap-1"} must happen 1 time(s)
- Fingerprint: 2a9547e185a8f98d

## rule-r16-post-to-approvals (R16)

Every refund must be posted to the approvals channel

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-999"} at 2026-05-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":5000,"order_id":"o-999"} must happen 1 time(s)
- Then `teamchat_post` {"channel":"approvals","text":{"contains":"t-101"}} must happen 1 time(s)
- Fingerprint: cdbf7cd8d9279cfc

## rule-r16-post-to-approvals-check (R16)

Every refund is posted to the approvals channel

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-101"} at 2026-05-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":5000,"order_id":"o-101"} must happen 1 time(s)
- Then `teamchat_post` {"channel":"approvals","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: 2b8a709e0fec8931

## rule-r16-post-to-approvals-new (R16)

Every refund triggers exactly one teamchat post in the approvals channel

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-999"} at 2026-05-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":5000,"order_id":"o-999"} must happen 1 time(s)
- Then `teamchat_post` {"channel":"approvals","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: 06366d1b239f9fd2
