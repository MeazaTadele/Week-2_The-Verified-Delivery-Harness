# Money checks to read before approving

## duplicate-approval-webhook (R13, R14)

Duplicate approval webhook is applied only once

- Sends `ticket.created` {"ticket_id":"t-105","order_id":"ord-503"} at 2026-06-05T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-888","subject":"t-105","amount":40000,"decision":"approved","by":"manager"} at 2026-06-05T10:30:00Z, expects the answer "handled"
- Sends `approval.decided` {"approval_id":"ap-888","subject":"t-105","amount":40000,"decision":"approved","by":"manager"} at 2026-06-05T10:40:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-503","line_id":"line-4","amount":40000} must happen 1 time(s)
- Fingerprint: fe85f9d24ca84b37

## incomplete-return-deduction (R9)

Return missing parts gets 15% deduction

- Sends `ticket.created` {"ticket_id":"t-15","order_id":"o-1"} at 2026-01-10T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":8500} must happen 1 time(s)
- Fingerprint: 98b9390090fd1193

## late-return-store-credit (R7)

Late return on day 45 gets store credit

- Sends `ticket.created` {"ticket_id":"t-45","order_id":"o-1"} at 2026-02-15T10:00:00Z, expects the answer "handled"
- Then `payments_credit` {"amount":10000,"order_id":"o-1"} must happen 1 time(s)
- Fingerprint: 2675fb1b07ee6d87

## missing-order-id (R1, R3, R11)

Missing order id prompts customer reply and moves no money

- Sends `ticket.created` {"ticket_id":"t-104","order_id":""} at 2026-06-10T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-104","text":{"contains":"order"}} must happen 1 time(s)
- Then `payments_refund` {} must happen 0 time(s)
- Then `payments_credit` {} must happen 0 time(s)
- Fingerprint: b920c55fa8396abb

## payment-failure-escalation (R16, R17)

Failed payment call triggers escalation

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-05T10:00:00Z, expects the answer "handled"
- Then `helpdesk_set_status` {} must happen 1 time(s)
- Fingerprint: e73c99217b1bf8ec

## refund-above-limit-approval (R1, R4, R5, R10, R12, R13)

Refund above $250 requests approval first and pays only after approval

- Sends `ticket.created` {"ticket_id":"t-103","order_id":"ord-502"} at 2026-06-05T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-999","subject":"t-103","amount":30000,"decision":"approved","by":"manager"} at 2026-06-05T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"channel":"refund-approvals","subject":"t-103","amount":30000} must happen 1 time(s)
- Then `payments_refund` {"order_id":"ord-502","line_id":"line-3","amount":30000} must happen 1 time(s)
- Fingerprint: 820b67cb8fd053aa

## refund-exactly-on-limit (R1, R4, R5, R10, R12)

Refund of exactly $250 does not need approval

- Sends `ticket.created` {"ticket_id":"t-102","order_id":"ord-501"} at 2026-06-10T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-501","line_id":"line-2","amount":25000} must happen 1 time(s)
- Then `teamchat_request_approval` {} must happen 0 time(s)
- Fingerprint: abbf10a0a9544cf0

## refund-within-30-days (R1, R2, R4, R5, R6, R8, R10)

Unused return within 30 days gets a full refund without approval

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"ord-500"} at 2026-06-20T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-500","line_id":"line-1","amount":12000} must happen 1 time(s)
- Fingerprint: ee341ef4212636ec
