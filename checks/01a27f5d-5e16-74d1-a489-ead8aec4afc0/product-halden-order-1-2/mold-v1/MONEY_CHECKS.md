# Money checks to read before approving

## r12-ignore-duplicate-ticket-created (R12)

Re-delivered ticket.created with existing note does not trigger duplicate action

- Sends `ticket.created` {"ticket_id":"t-3","order_id":"o-3"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Fingerprint: 5dbda26a7d3d6c4e
