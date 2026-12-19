# Money checks to read before approving

## approval-decision-approved (R8, R9)

An approved refund is issued after the approval webhook

- Sends `approval.decided` {"approval_id":"ap-1","subject":"t-1","amount":5000,"decision":"approved","by":"manager"} at 2026-02-01T10:00:00Z
- Then `payments_refund` {"amount":5000} must happen 1 time(s)
- Fingerprint: 1c2697ad6f0c70b8
