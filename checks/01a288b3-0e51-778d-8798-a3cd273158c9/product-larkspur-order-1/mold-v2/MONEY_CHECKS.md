# Money checks to read before approving

## missing-item-refund-high (R8)

Missing item refund above 20.00 EUR requires Aoife approval in accounts

- Sends `ticket.created` {"ticket_id":"t-mis-02","order_id":"ord-mis-02"} at 2026-06-10T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-mis-02","subject":"t-mis-02","amount":3500,"decision":"approved","by":"Aoife"} at 2026-06-10T11:00:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"channel":"accounts","amount":3500,"subject":"t-mis-02"} must happen 1 time(s)
- Then `payments_refund` {"order_id":"ord-mis-02","amount":3500} must happen 1 time(s)
- Fingerprint: b14eb31bc89420a7

## missing-item-refund-low (R8)

Missing item refund of 20.00 EUR or less moves without approval

- Sends `ticket.created` {"ticket_id":"t-mis-01","order_id":"ord-mis-01"} at 2026-06-10T10:00:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-mis-01","amount":1850} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-mis-01"} must happen 1 time(s)
- Fingerprint: 96491c64a24eae5a

## spoiled-item-no-photo (R9)

Spoiled item complaint without a photo asks customer for photo and moves no money

- Sends `ticket.created` {"ticket_id":"t-spoil-01","order_id":"ord-spoil-01"} at 2026-06-10T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-spoil-01","text":{"contains":"photo"}} must happen 1 time(s)
- Fingerprint: 4e35b3e949ff068f

## spoiled-item-with-photo (R9)

Spoiled item complaint with a photo refunds card for meal price without store credit

- Sends `ticket.created` {"ticket_id":"t-spoil-02","order_id":"ord-spoil-02"} at 2026-06-10T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-spoil-02","amount":2200} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-spoil-02"} must happen 1 time(s)
- Fingerprint: 5db246ccc86c88a4
