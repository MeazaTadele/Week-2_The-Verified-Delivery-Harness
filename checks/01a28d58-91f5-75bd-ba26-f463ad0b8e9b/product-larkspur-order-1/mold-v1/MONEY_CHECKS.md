# Money checks to read before approving

## approval-decided-duplicate-ignored (R17)

Duplicate approval decisions are ignored

- Sends `approval.decided` {"approval_id":"ap-1","decision":"approved"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Sends `approval.decided` {"approval_id":"ap-1","decision":"rejected"} at 2026-03-01T10:05:00Z, expects the answer "handled"
- Then `teamchat_get_approval` {"approval_id":"ap-1"} must happen 1 time(s)
- Fingerprint: 6dfa884fc5d3c515

## missing-item-refund-retail (R1, R10, R13, R19, R20)

Missing item complaint on a retail order triggers a direct refund

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"O-1001"} at 2026-03-11T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"O-1001","amount":4500} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-101","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"t-101","status":"solved"} must happen 1 time(s)
- Fingerprint: 294262bf2d0ea237

## office-order-approval-flow (R1, R10, R12, R14, R16, R19, R20)

Office order refund requires team chat approval before execution

- Sends `ticket.created` {"ticket_id":"t-202","order_id":"O-2001"} at 2026-03-11T11:00:00Z, expects the answer "deferred"
- Sends `webhook:approval.decided` {"approval_id":"ap-999","subject":"t-202","amount":6000,"decision":"approved","by":"Tomás"} at 2026-03-11T11:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"channel":"office-orders","subject":"t-202"} must happen 1 time(s)
- Then `payments_refund` {"order_id":"O-2001","amount":6000} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-202","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"t-202","status":"solved"} must happen 1 time(s)
- Fingerprint: af8c742fd8ccf8ff

## spoiled-item-credit-with-photo (R11, R19, R20)

Spoiled item claim with photo issues store credit

- Sends `ticket.created` {"ticket_id":"t-spoil-1","order_id":"ord-spoil-1"} at 2026-03-02T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {"order_id":"ord-spoil-1","amount":1500} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-spoil-1","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"t-spoil-1","status":"solved"} must happen 1 time(s)
- Fingerprint: f306ae1374bad532

## spoiled-item-no-photo (R11, R19, R20)

Spoiled item claim without photo asks for photo and moves no money

- Sends `ticket.created` {"ticket_id":"t-spoil-2","order_id":"ord-spoil-2"} at 2026-03-02T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-spoil-2","text":{"contains":"photo"}} must happen 1 time(s)
- Fingerprint: 8740c11720e7e9cd
