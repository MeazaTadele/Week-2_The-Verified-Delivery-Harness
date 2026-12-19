# Money checks to read before approving

## missing-item-refund (R2, R5)

A missing item is refunded to the original card at the meal's price

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-500"} at 2026-03-04T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-500","amount":5000} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-101","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Fingerprint: 69abc2cf5331f3a4

## office-order-approval-flow (R9, R10)

Office orders require approval before refunding

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-office-1"} at 2026-03-03T10:00:00Z, expects the answer "handled"
- Sends `approval.decided` {"approval_id":"ap-999","subject":"t-1","amount":2000,"decision":"approved","by":"Tomás"} at 2026-03-03T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"channel":"office-orders","subject":"t-1"} must happen 1 time(s)
- Then `payments_refund` {"order_id":"o-office-1","amount":2000} must happen 1 time(s)
- Fingerprint: e0f9cdbd8d7d9ddc
