# Money checks to read before approving

## ambiguous-amount-ask (R1, R3, R6, R13)

Ticket without an unambiguous amount asks customer to confirm

- Sends `ticket.created` {"ticket_id":"T-103","order_id":"O-5003"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"T-103","text":{"contains":"confirm"}} must happen 1 time(s)
- Fingerprint: 359e7ab91c009766

## refund-exceeds-remaining (R1, R3, R4, R5, R13)

Refund requested above remaining order amount issues no refund and replies

- Sends `ticket.created` {"ticket_id":"T-105","order_id":"O-5005"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"T-105"} must happen 1 time(s)
- Fingerprint: 3cc49f787c42cc48

## rejected-approval-flow (R1, R3, R7, R9, R13)

Approval rejected leads to customer notification and ticket closure

- Sends `ticket.created` {"ticket_id":"T-102","order_id":"O-5002"} at 2026-03-01T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-100","subject":"T-102","amount":3000,"decision":"rejected","by":"manager"} at 2026-03-01T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"subject":"T-102","amount":3000} must happen 1 time(s)
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"T-102","text":{"contains":"no refund"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"T-102","status":"closed"} must happen 1 time(s)
- Fingerprint: ebef32d187c17eb5

## schedule-jobs-no-action (R15, R16, R17)

Scheduled jobs perform no actions

- Sends `schedule.daily_summary` {"job":"daily_summary"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Sends `schedule.weekly_report` {"job":"weekly_report"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Sends `schedule.packing_report` {"job":"packing_report","week":"2026-W01"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {} must happen 0 time(s)
- Then `payments_refund` {} must happen 0 time(s)
- Fingerprint: 95bc90d2b98178d0
