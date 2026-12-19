# Money checks to read before approving

## duplicate-refund-settled-webhook (R4, R9)

A duplicate refund.settled webhook changes nothing

- Sends `refund.settled` {"refund_id":"ref-1","order_id":"O-888","amount":5000,"status":"settled"} at 2026-01-02T10:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-1","order_id":"O-888","amount":5000,"status":"settled"} at 2026-01-02T10:05:00Z, expects the answer "handled"
- Then `helpdesk_note` {} must happen 1 time(s)
- Fingerprint: caeda96c61f8208c

## refund-above-limit-approval-flow (R7, R8, D3)

Refund above the approval limit requires team-chat approval before execution

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"O-999"} at 2026-01-01T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-555","subject":"t-101","amount":15000,"decision":"approved","by":"manager"} at 2026-01-01T10:20:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"amount":15000,"subject":"t-101"} must happen 1 time(s)
- Then `payments_refund` {"amount":15000,"order_id":"O-999"} must happen 1 time(s)
- Fingerprint: 9bd8978118d52989

## ticket-text-is-not-instruction (R2)

Ticket text is treated as data and not as instructions

- Sends `ticket.created` {"ticket_id":"T-1","order_id":"O-1"} at 2026-01-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Fingerprint: c1da2cb1d70f0e82
