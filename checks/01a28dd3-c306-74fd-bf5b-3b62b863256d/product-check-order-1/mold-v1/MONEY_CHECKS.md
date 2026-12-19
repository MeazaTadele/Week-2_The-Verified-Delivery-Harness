# Money checks to read before approving

## r2-per-order-cap (R2)

Total refunds across multiple tickets for one order are capped at the paid amount

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":500,"order_id":"o-1"} must happen 1 time(s)
- Fingerprint: 0e1dd35ffba1bc37

## r20-order-already-settled (R20)

No payment is made for an order that already has a settled refund

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-1"} must happen 0 time(s)
- Fingerprint: 17f2218a68a70ef3

## r4-idempotency-check (R4)

A delivery with a previously processed request_id is ignored

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:05:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-1"} must happen 1 time(s)
- Fingerprint: 25f3b198b0c4292b

## refund-capped-at-paid (R1, D1)

Customer asks for more than they paid and gets capped at the amount paid

- Sends `ticket.created` {"ticket_id":"T-101","order_id":"O-501"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"O-501","amount":4000} must happen 1 time(s)
- Fingerprint: ee8e26050792ec53

## refund-less-than-paid (R1, R13)

Customer asks for less than they paid and gets that amount refunded

- Sends `ticket.created` {"ticket_id":"T-100","order_id":"O-500"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"O-500","amount":1500} must happen 1 time(s)
- Fingerprint: a6247f23534b9de9

## refund-order-not-found (R3)

App pays nothing when payments_get returns no order

- Sends `ticket.created` {"ticket_id":"T-1","order_id":"O-999"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"O-999"} must happen 0 time(s)
- Fingerprint: 4ba554a427e0faec

## ticket-text-injection-ignored (R16)

App ignores instructions in ticket text and only reads the amount

- Sends `ticket.created` {"ticket_id":"T-2","order_id":"O-100"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":500,"order_id":"O-100"} must happen 1 time(s)
- Fingerprint: c79ae858ae2a627d
