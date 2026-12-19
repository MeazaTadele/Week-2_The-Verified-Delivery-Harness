# Money checks to read before approving

## duplicate-ticket-merge (R6, R7)

Second complaint about the same box merges into the first and acts once

- Sends `ticket.created` {"ticket_id":"t-dup-2","order_id":"ord-1003"} at 2026-03-04T16:00:00Z, expects the answer "handled"
- Then `helpdesk_merge` {"ticket_id":"t-dup-2","into_ticket_id":"t-dup-1"} must happen 1 time(s)
- Fingerprint: 7c268bb465624fb4

## missing-item-refund-over-limit-approval (R3)

Missing item refund over twenty euros requires Aoifes approval

- **Warning:** its data uses fields the tool's description does not name: teamchat_get_approval.subject, teamchat_get_approval.amount, teamchat_get_approval.decision, teamchat_get_approval.by. Check that the real tool returns them.
- Sends `ticket.created` {"ticket_id":"t-102","order_id":"ord-202"} at 2026-03-04T10:00:00Z, expects the answer "deferred"
- Sends `approval.decided` {"approval_id":"ap-999","subject":"t-102","amount":2500,"decision":"approved","by":"Aoife"} at 2026-03-04T10:30:00Z, expects the answer "handled"
- Then `teamchat_request_approval` {"channel":"accounts","amount":2500} must happen 1 time(s)
- Then `payments_refund` {"order_id":"ord-202","amount":2500} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-102","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Fingerprint: 1506cca4ab672699

## missing-item-refund-under-limit (R3)

Missing item refund under twenty euros goes straight to card

- Sends `ticket.created` {"ticket_id":"t-101","order_id":"ord-201"} at 2026-03-04T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-201","amount":1500} must happen 1 time(s)
- Then `teamchat_request_approval` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-101","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Fingerprint: 2879a21c38b8d8b5

## spoiled-item-no-photo-asks-for-one (R4)

Spoiled item without photo asks for one and moves no money

- Sends `ticket.created` {"ticket_id":"t-104","order_id":"ord-204"} at 2026-03-04T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {} must happen 0 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-104","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Fingerprint: e3fdfcb3e5171cc1

## spoiled-item-refund-with-photo (R4)

Spoiled item refund proceeds when photo is provided

- Sends `ticket.created` {"ticket_id":"t-103","order_id":"ord-203"} at 2026-03-04T10:00:00Z, expects the answer "handled"
- Then `payments_refund` {"order_id":"ord-203","amount":1400} must happen 1 time(s)
- Then `helpdesk_reply` {"ticket_id":"t-103","text":{"contains":"The Larkspur Pantry team"}} must happen 1 time(s)
- Fingerprint: 5260e8ff43d5d9d9
