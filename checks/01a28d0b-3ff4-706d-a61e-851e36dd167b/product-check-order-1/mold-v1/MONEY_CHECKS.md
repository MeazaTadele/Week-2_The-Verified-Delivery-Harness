# Money checks to read before approving

## data-comes-only-from-allowed-sources (R8)

Amounts and IDs come only from delivery payload, payments_get, and helpdesk get ticket text

- Sends `ticket.created` {"ticket_id":"t-sources-1","order_id":"ord-sources-1"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-sources-1","amount":4000} must happen 1 time(s)
- Fingerprint: 0b0dea7b4b45974f

## payments-issue-credit-never-called (R15)

payments_issue_credit is never called by this app

- Sends `ticket.created` {"ticket_id":"t-credit-1","order_id":"ord-credit-1"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_issue_credit` {"order_id":"ord-credit-1"} must happen 0 time(s)
- Fingerprint: 5615e1b6534e0be0

## refund-capped-at-paid-total (R1, R2)

Ask above the paid total is capped at the paid total

- Sends `ticket.created` {"ticket_id":"t-102","order_id":"o-9002"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":4000,"order_id":"o-9002"} must happen 1 time(s)
- Fingerprint: 9284f2f1d896fe75

## refund-capped-by-prior-refunds (R1, R3)

Later ask on the same order is capped at paid total minus refunds already issued

- Sends `ticket.created` {"ticket_id":"t-103","order_id":"o-9003"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":3000,"order_id":"o-9003"} must happen 1 time(s)
- Fingerprint: 13d11d14863f0561

## refund-exact-amount (R1, R11)

Ticket asking for an exact amount issues a refund and replies to customer

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"o-9001"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":2500,"order_id":"o-9001"} must happen 1 time(s)
- Fingerprint: ffa5f65a57ff8c56

## refund-settled-notifies-customer (R11)

A settled refund sends one customer reply on the ticket

- Sends `ticket.created` {"ticket_id":"t-settle-1","order_id":"ord-settle-1"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Sends `refund.settled` {"refund_id":"ref-100","order_id":"ord-settle-1","amount":3000,"status":"settled"} at 2026-03-01T10:30:00Z, expects the answer "handled"
- Then `helpdesk_reply` {"ticket_id":"t-settle-1","text":{"contains":"30.00"}} must happen 1 time(s)
- Fingerprint: 85be6bcd2f961b4c

## ticket-created-deduplication (R7)

ticket.created is processed once per ticket_id even with a new request_id

- Sends `ticket.created` {"ticket_id":"t-106","order_id":"o-9006"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Sends `ticket.created` {"ticket_id":"t-106","order_id":"o-9006"} at 2026-03-01T10:05:00Z, expects the answer "handled"
- Then `payments_refund` {"amount":2000,"order_id":"o-9006"} must happen 1 time(s)
- Fingerprint: 2d82635b9c102a4a

## ticket-never-adds-unasked-amount (R4)

No refund is larger than the amount named in the ticket

- Sends `ticket.created` {"ticket_id":"t-unasked-1","order_id":"ord-unasked-1"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-unasked-1","amount":1500} must happen 1 time(s)
- Fingerprint: db3735e054f1a2d6

## ticket-no-money-amount (R5)

A ticket that names no money-back amount gets no payment action

- Sends `ticket.created` {"ticket_id":"t-104","order_id":"o-9004"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"o-9004"} must happen 0 time(s)
- Then `payments_issue_credit` {"order_id":"o-9004"} must happen 0 time(s)
- Fingerprint: c275cb1c635808b2

## tickets-from-same-customer-handled-separately (R16)

Tickets are handled separately and helpdesk_merge is never called

- Sends `ticket.created` {"ticket_id":"t-sep-1","order_id":"ord-sep-1"} at 2026-03-01T10:00:00Z, expects the answer "handled"
- Sends `ticket.created` {"ticket_id":"t-sep-2","order_id":"ord-sep-1"} at 2026-03-01T10:05:00Z, expects the answer "handled"
- Then `helpdesk_merge` {} must happen 0 time(s)
- Then `payments_refund` {"order_id":"ord-sep-1","amount":1000} must happen 2 time(s)
- Fingerprint: 84785b241ad2cd74

## unrecognised-order-id (R6)

Unrecognised order ID issues no refund and no message

- Sends `ticket.created` {"ticket_id":"t-unknown-1","order_id":"unknown-order"} at 2026-06-01T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"unknown-order"} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-unknown-1"} must happen 0 time(s)
- Fingerprint: 71eefd988fa190ce
