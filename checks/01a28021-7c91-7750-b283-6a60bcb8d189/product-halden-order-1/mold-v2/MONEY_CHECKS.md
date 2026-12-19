# Money checks to read before approving

## approval-decision-approved (R8, R9)

An approved refund is issued after the approval webhook

- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-1","amount":5000,"decision":"approved","by":"manager"} at 2026-02-01T10:00:00Z
- Then `payments_refund` {"amount":5000} must happen 1 time(s)
- Fingerprint: 1c2697ad6f0c70b8

## refund-above-limit-approval-flow (R8, D1)

Refund above $150 limit triggers approval request and waits for decision

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"O-999"} at 2026-01-05T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-555","subject":"t-101","amount":19200,"decision":"approved","by":"manager"} at 2026-01-05T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"amount":19200} must happen 1 time(s)
- Then `payments_refund` {"amount":19200} must happen 1 time(s)
- Fingerprint: edfbf4696872d17c

## return-window-day-30 (R2, R12)

Return on day 30 is within the 30-day window

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-31T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":10000} must happen 1 time(s)
- Fingerprint: 75164af140331f47
