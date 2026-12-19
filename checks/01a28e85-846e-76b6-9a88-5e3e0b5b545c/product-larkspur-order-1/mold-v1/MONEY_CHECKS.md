# Money checks to read before approving

## duplicate-ticket-merge (R6, R7)

Second complaint about the same box merges into the first and acts once

- Sends `ticket.created` {"ticket_id":"t-dup-2","order_id":"ord-1003"} at 2026-03-04T16:00:00Z, expects the answer "handled"
- Then `helpdesk_merge` {"ticket_id":"t-dup-2","into_ticket_id":"t-dup-1"} must happen 1 time(s)
- Fingerprint: 7c268bb465624fb4

## refund-settled-webhook (R3)

Refund settled webhook updates state without additional error

- Sends `refund.settled` {"refund_id":"ref-123","order_id":"ORD-888","amount":1500,"status":"settled"} at 2026-03-02T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ORD-888"} must happen 0 time(s)
- Fingerprint: b908673564724bb7

## spoiled-item-without-photo (R4, R7)

Spoiled item complaint without a photo asks for photo and moves no money

- Sends `ticket.created` {"ticket_id":"t-spoiled-1","order_id":"ord-1002"} at 2026-03-04T15:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {"order_id":"ord-1002"} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-spoiled-1","text":{"contains":"photo"}} must happen 1 time(s)
- Fingerprint: 684effe6910a63d7
