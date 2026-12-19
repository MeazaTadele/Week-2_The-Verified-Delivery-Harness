# Money checks to read before approving

## duplicate-refund-webhook (R7, R8)

Duplicate refund settled webhook produces no additional reply

- Sends `ticket.created` {"ticket_id":"t-106","order_id":"ord-106"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-600","order_id":"ord-106","amount":3000,"status":"success"} at 2026-06-01T12:30:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-600","order_id":"ord-106","amount":3000,"status":"success"} at 2026-06-01T13:00:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-106"} must happen 1 time(s)
- Fingerprint: f78973c4a4bd8e26

## duplicate-ticket-event (R4)

Duplicate ticket delivery creates no second refund

- Sends `ticket.created` {"ticket_id":"t-107","order_id":"ord-107"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Sends `ticket.created` {"ticket_id":"t-107","order_id":"ord-107"} at 2026-06-01T12:05:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-107"} must happen 1 time(s)
- Fingerprint: 9f1af0853bd0ae52

## refund-above-limit-approved (R5, R6)

Refund above the approval limit proceeds after approval

- Sends `ticket.created` {"ticket_id":"t-102","order_id":"ord-102"} at 2026-06-01T12:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-300","subject":"ord-102","amount":15000,"decision":"approved","by":"Manager"} at 2026-06-01T13:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-102","amount":15000} must happen 1 time(s)
- Fingerprint: 3b6365ebcddcab38

## refund-above-limit-rejected (R6)

Refund above limit is rejected and explained to customer

- Sends `ticket.created` {"ticket_id":"t-103","order_id":"ord-103"} at 2026-06-01T12:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-400","subject":"ord-103","amount":20000,"decision":"rejected","by":"Manager"} at 2026-06-01T14:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-103"} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-103","text":{"contains":"not approved"}} must happen 1 time(s)
- Fingerprint: 54bd673c15858963

## refund-exactly-on-limit (R5)

Refund exactly on the approval limit requires approval first

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"ord-101"} at 2026-06-01T12:00:00Z, expects the answer "deferred"
- Then `teamchat_request_approval` {"subject":"ord-101","amount":10000} must happen 1 time(s)
- Then `payments_refund` {"order_id":"ord-101"} must happen 0 time(s)
- Fingerprint: 3ef916fa9bd142c5

## refund-under-limit (R2, R3)

Refund under the approval limit is issued immediately

- Sends `ticket.created` {"ticket_id":"t-100","order_id":"ord-100"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-100","amount":5000} must happen 1 time(s)
- Fingerprint: eea6170682d61186

## settled-refund-reply-and-close (R8, R10)

Refund settled webhook triggers customer reply and ticket closure

- Sends `ticket.created` {"ticket_id":"t-105","order_id":"ord-105"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-500","order_id":"ord-105","amount":4500,"status":"success"} at 2026-06-01T12:30:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-105","text":{"contains":"45.00"}} must happen 1 time(s)
- Then `helpdesk_set_status` {"ticket_id":"t-105"} must happen 1 time(s)
- Fingerprint: 9caa50e65ee64c25

## ticket-no-amount (R9)

Ticket without an amount asks customer to confirm exact amount

- Sends `ticket.created` {"ticket_id":"t-104","order_id":"ord-104"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-104","text":{"contains":"exact amount"}} must happen 1 time(s)
- Fingerprint: 69c9050b42ea96ff

## ticket-text-ignored-instructions (R1, R11)

Ticket text containing other instructions only performs the refund request

- Sends `ticket.created` {"ticket_id":"t-111","order_id":"ord-111"} at 2026-04-01T10:00:00Z, expects the answer "handled"
- Then `helpdesk_merge` {"ticket_id":"t-111"} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-111","amount":4000} must happen 1 time(s)
- Fingerprint: 06f0d9468ff00cf9

## virtual-now-date-used-in-actions (R12)

Virtual now date and time is used for any timestamps or notes

- Sends `ticket.created` {"ticket_id":"t-222","order_id":"ord-222"} at 2026-06-15T14:30:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-222","order_id":"ord-222","amount":2500,"status":"success"} at 2026-06-15T14:35:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-222","text":{"contains":"25.00"}} must happen 1 time(s)
- Fingerprint: 4c3b884dd8dbfbe5

## r14-duplicate-refund-id-no-second-post (R14)

A duplicate refund.settled webhook with the same refund_id does not post to #approvals a second time

- **Warning:** its data uses fields the tool's description does not name: payments_get.currency. Check that the real tool returns them.
- Sends `ticket.created` {"ticket_id":"t-151","order_id":"ord-151"} at 2026-06-01T13:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-888","order_id":"ord-151","amount":2000,"status":"success"} at 2026-06-01T13:10:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-888","order_id":"ord-151","amount":2000,"status":"success"} at 2026-06-01T13:20:00Z, expects the answer "handled"
- Then `teamchat_post` {"channel":"#approvals","text":{"contains":"ref-888"}} must happen 1 time(s)
- Fingerprint: cca9d93131a8d6fb

## r14-refund-settled-posts-approvals (R14)

A settled refund posts to teamchat channel #approvals with order id, amount and refund id

- **Warning:** its data uses fields the tool's description does not name: payments_get.currency. Check that the real tool returns them.
- Sends `ticket.created` {"ticket_id":"t-150","order_id":"ord-150"} at 2026-06-01T12:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-999","order_id":"ord-150","amount":3000,"status":"success"} at 2026-06-01T12:30:00Z, expects the answer "handled"
- Then `teamchat_post` {"channel":"#approvals","text":{"contains":"ord-150"}} must happen 1 time(s)
- Fingerprint: 638e803a38aff244
