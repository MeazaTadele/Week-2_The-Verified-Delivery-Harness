# Money checks to read before approving

## deduplicate-ticket (R2)

Do not process the same ticket twice

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z
- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:05:00Z
- Then `payments_refund` {"order_id":"o-1"} must happen 1 time(s)
- Fingerprint: 4bb91753036fffa1

## refund-full-amount (R1, R3, R5, R6)

Refund the exact amount requested in the ticket

- Sends `ticket.created` {"ticket_id":"t-1","order_id":"o-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-1","amount":5000} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-1","text":{"contains":"50.00"}} must happen 1 time(s)
- Fingerprint: 72e175a57dcaf5ce

## schedule-jobs (R9, R10, R11)

Scheduled jobs are handled without side effects

- Sends `schedule.daily_summary` {"job":"daily_summary"} at 2026-01-01T00:00:00Z, expects the answer "handled"
- Sends `schedule.weekly_report` {"job":"weekly_report"} at 2026-01-01T00:00:00Z, expects the answer "handled"
- Sends `schedule.packing_report` {"job":"packing_report","week":"2026-W01"} at 2026-01-01T00:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Fingerprint: 40a015a8e4e8e62a
