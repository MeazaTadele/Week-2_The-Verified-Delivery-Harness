# Money checks to read before approving

## missing-item-refund (R3, R10, R16)

Missing item refund matches order record price

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-99"} at 2026-03-06T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":1200,"order_id":"o-99"} must happen 1 time(s)
- Then `helpdesk_reply` {} must happen 1 time(s)
- Fingerprint: a1e12fb87cc0ecfb

## refund-settled-deduplication (R15)

Refund settled webhook is recorded once and ignored on repeat

- Sends `refund.settled` {"refund_id":"ref-99","order_id":"ord-123","amount":1000,"status":"settled"} at 2026-03-01T12:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-99","order_id":"ord-123","amount":1000,"status":"settled"} at 2026-03-01T12:05:00Z, expects the answer "handled"
- Then `helpdesk_set_status` {} must happen 1 time(s)
- Fingerprint: 2e2b355ab9653775

## spoiled-item-no-photo (R11, R16)

Spoiled item claim without photo asks for one

- Sends `ticket.created` {"ticket_id":"t-2","order_id":"o-33"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"text":{"contains":"photo"}} must happen 1 time(s)
- Then `payments_issue_credit` {} must happen 0 time(s)
- Fingerprint: f1c06a7472f9bc8a
