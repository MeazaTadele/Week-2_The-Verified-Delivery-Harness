# Money checks to read before approving

## r10-refund-settled (R10, R13)

Confirm refund to customer and close ticket on settlement

- Sends `refund.settled` {"refund_id":"ref-1","order_id":"o-1","amount":5000,"status":"settled"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {} must happen 1 time(s)
- Then `helpdesk_set_status` {"status":"solved"} must happen 1 time(s)
- Fingerprint: 717337240d084569

## r9-approval-rejected (R9, R11)

Handle rejected approval by notifying team and leaving ticket open

- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-1","amount":5000,"decision":"rejected","by":"team"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `teamchat_post` {"text":{"contains":"rejected"}} must happen 1 time(s)
- Fingerprint: 7036af33fc104b82

## refund-above-limit-approval (R8)

Refund above the approval limit requests team approval

- Sends `ticket.created` {"ticket_id":"t-2","order_id":"O-200"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Sends `approval.decided` {"approval_id":"ap-99","subject":"t-2","amount":20000,"decision":"approved","by":"manager"} at 2026-01-01T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"amount":20000} must happen 1 time(s)
- Then `payments_refund` {"amount":20000} must happen 1 time(s)
- Fingerprint: 0b3d676555842628
