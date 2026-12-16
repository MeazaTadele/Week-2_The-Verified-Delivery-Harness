# Practice run 1: factory-contract-check (16 Dec 2026)

First Sim Hours run of the whole harness, from Meaza's laptop over the relay. Free practice
scenario (100 runs), not a graded attempt. Notes written while the run was going; the debrief and
full terminal output are to be added when it closes.

## What happened so far

1. `describe` and `submit_order` answered; order `check-order-1`, product `product-check-order-1`.
2. Discovery, examiner and agreement filter ran.
3. 5 money checks waited for approval. Meaza read and approved all 5 (record on her laptop:
   `runtime\checks\product-check-order-1\approvals.json`).
4. Build 1.0.0: Pi could not find Qwen4 on NVIDIA (`Model ... not found`) and fell back to Gemini
   3.5 Flash-Lite. Cause found and fixed during the run (P58, commit 10807c0); the run itself still
   uses the old code.

## The 5 money checks Meaza approved (amounts in cents)

| Check | Situation | Expects |
|---|---|---|
| capped-refund-remaining | paid 10000, refunded 2000, remaining 8000; customer asks 150.00 | refund 8000 once; reply contains "80"; solved |
| duplicate-ticket-ignored | paid 5000; customer asks 30.00; same ticket sent twice | refund 3000 once; one reply |
| limit-refund-200 | paid 30000; customer asks 200.00 | refund 20000, no approval request |
| small-refund-exact | paid 10000; customer asks 50.00 | refund 5000; reply contains the refund reference "ref-999"; solved |
| store-credit-issued | paid 10000, `can_refund: false`; customer asks 45.00 | no refund; credit 4500; reply contains "credit" |

## To look at after the run (questions, not conclusions)

1. **No money check covers the approval path.** None sends a refund above the $200 limit and expects
   `teamchat_request_approval` with no refund. The riskiest rule may have no hidden check, or only
   a non-money one. Check `split.json` and the cases folder.
2. **Every check cites almost the same rules** (R1, R2, R3, R5, R9, R10, R15, R17, R18). Either the
   examiner lists rules a check does not really test, which would make "every rule has a check"
   look better than it is, or the rules overlap. Compare with the mold (gap G48 is related).
3. **limit-refund-200:** does the mold say approval is needed *above* $200 or *at or above*? Approved
   on the assumption "above".
4. **store-credit-issued:** did a client's person say that store credit replaces a refund when
   `can_refund` is false, or did the examiner invent it?
5. **Weak reply checks:** "contains 80" also matches "180" or "8000"; one word ("credit") or one
   reference is all that is checked in a reply.
6. **The customer messages give no reason** ("Refund 150.00 please"). If the client's rules depend
   on a reason, these checks test less than they seem to.
7. Did the approval wait slow the run, and would the change order's approval delay "change live"?

## Meaza's approvals, as she made them

Meaza typed her name and answered `y` to each of the 5 money checks, in this order:
capped-refund-remaining (7ae42ab4ecd751d7), duplicate-ticket-ignored (e1daceda8c341c79),
limit-refund-200 (502ff3b0548c6cd8), small-refund-exact (309cbd996e998faf),
store-credit-issued (bf85df36e5218ede). "Approved 5 of 5." For limit-refund-200 she approved on
the reading "approval only above $200". She approved store-credit-issued before the mold could be
read (the mold file is written only when the build starts).

## How the order ended

- Builds 1 to 4 all ran on Gemini 3.5 Flash-Lite (Qwen4 not found: the P58 bug, still in her copy).
- Attempt 1 and 4: 2 crashes and 1 sample miss in the practice run. Attempts 2 and 3: gate 4/5.
- `order check-order-1: failed / build: no build passed the gate in 4 attempts (best 4/5)`.
- The one failing check every time: **store-credit-issued**. Gate record: "expected payments_refund
  0 time(s), saw 1; expected payments_issue_credit {order_id: ord-507, amount: 4500} 1 time(s), saw 0;
  expected helpdesk_reply containing 'credit' 1 time(s), saw 0".

## Why store-credit-issued failed (question 4 answered)

- The mold's R8: "Use payments_issue_credit only when payments_get shows the original payment cannot
  be refunded". Its source is **DEFAULT** (no client person said it). The mold also lists it as a
  question to confirm with the client.
- The real `payments_get` returns "Paid, refunded, credited and remaining amounts of an order, in
  minor units" (world-tools.json). **It has no `can_refund` field.** The examiner invented the field
  for the check's situation.
- The app refunds first and issues credit only when the refund call fails (product.ts lines 185-191),
  which is the only way the real world can show "cannot be refunded". In the check the refund did not
  fail, so the app refunded. No correct app could pass this check.
- So: a harness default that the tools cannot observe, then an examiner check built on a made-up
  field, and nothing that questions one check that blocks every build. Gaps G54 and G55.
