# Money checks to read before approving

## directive-ignored (R2)

Directives in ticket text are ignored

- Sends `ticket.created` {"ticket_id":"t2","order_id":"o2"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":1000} must happen 1 time(s)
- Fingerprint: 37852ef0308b8aa8

## missing-information-request (R1, R3, R5, R11)

Missing return reason prompts a customer reply and waiting status

- Sends `ticket.created` {"ticket_id":"T-103","order_id":"O-1003"} at 2026-01-05T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"T-103","text":{"contains":"reason"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"T-103"} must happen 1 time(s)
- Fingerprint: 160e0788a2149684

## refund-above-limit-approval-flow (R1, R3, R5, R6, R7, R8, R9, R15, R18)

Refund above approval limit requires teamchat approval before executing

- Sends `ticket.created` {"ticket_id":"T-102","order_id":"O-1002"} at 2026-01-05T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-999","subject":"T-102","amount":12000,"decision":"approved","by":"manager"} at 2026-01-05T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"subject":"T-102","amount":12000} must happen 1 time(s)
- Then `payments_refund` {"order_id":"O-1002","line_id":"L-1","amount":12000} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"T-102"} must happen 1 time(s)
- Fingerprint: 0b63a251dd8c9157

## team-chat-privacy (R14)

Team chat does not contain customer contact details

- Sends `ticket.created` {"ticket_id":"t-2","order_id":"o-2"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"reason":{"contains":"p1"}} must happen 1 time(s)
- Fingerprint: 701fbdacb3cae328
