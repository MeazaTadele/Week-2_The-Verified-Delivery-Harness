# Money checks to read before approving

## missing-item-refund (R8, R15, R21)

Missing item refund is processed to the card

- Sends `ticket.created` {"ticket_id":"t1","order_id":"o1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":2000,"order_id":"o1"} must happen 1 time(s)
- Fingerprint: 7c30040e988dcb33

## spoiled-item-no-photo (R9)

Spoiled item without photo asks for one and moves no money

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o2"} at 2026-03-02T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"text":{"contains":"photo"}} must happen 1 time(s)
- Then `payments_issue_credit` {} must happen 0 time(s)
- Fingerprint: d30683eaa633fda6
