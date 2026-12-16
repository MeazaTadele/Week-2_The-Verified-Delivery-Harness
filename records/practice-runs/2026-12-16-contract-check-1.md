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

## The debrief (screenshots Meaza shared, 16 Dec)

Run `01a27dea…`, scenario factory-contract-check, status closed, ended "abandoned" (she ended it after
the order failed, as advised).

- **Score 0, "Non-existent", 0 of 0 facts established.** Every axis except discovery and cost says
  "phase acceptance not reached": no app was ever released, so no traffic was scored. This is the
  failed build (G55), not a contract fault: the contract check itself had passed earlier.
- **change: "0 of 2 check(s) at full marks".** The scenario holds 2 change checks, so it would have
  sent change orders after the release. This is where the change-order time (G49) would count.
- **discovery and cost: "not measured".** Discovery: "no hidden requirements" in this scenario. Cost:
  "the run used no model gateway" (we use our own free models, D11, so cost is never measured by
  Sim Hours; RESULTS.md reports tokens instead).
- **Events:** every event is at virtual time 0:00: run started, phase "order" entered, one
  `endpoint.called` and `endpoint.answered` (the submit_order), then `run.ended` and `grade.emitted`.
  My reading (not confirmed): the virtual clock does not move while the harness builds, so build time
  does not use up the shift in virtual minutes; only the 120-minute wall-clock limit below does.
- **Lever snapshot (the run's fixed settings), the ones that matter to us:**
  - `sandbox.run.max_minutes` 120 and `solve.mcp_connection.max_minutes` 120: a run (and its world
    connection) lasts at most 2 hours of real time. A build plus a change order must fit in that.
  - `runs.max_active` 1: one open run per endpoint (as we found).
  - `project.player.max_tool_calls` 60: a limit of 60 tool calls. **Not clear to whom it applies.**
    If it counts the harness's world calls (discovery questions plus reads), a 23-question discovery
    would use a third of it. To ask the staff or on Ask Swan before the graded run.
  - `personas.reply_timeout_s` 20: a client person has 20 s to answer a discovery question.
  - "recorded on another engine version": the run was graded on engine 0.48.1; noted only.

## Practice run 2 (16 Dec, run 01a27e1a…): what happened

- The relay first started nothing: Sim Hours sent `check-order-1` again, and the front door treated
  it as a repeat of run 1's order. Fixed (P67); the run was ended and a new one started.
- In the new run: discovery passed, then "the agreement filter dropped every check".
  - The examiner wrote 3 checks and 3 samples. Kept: `refund-exactly-250`. Rejected:
    `refund-above-250-approval-flow` (approval id `ap-99` "not answered", though the check's own
    approval request returns it: P69) and `reject-unparseable-amount` (order `o3` with no payment
    data: a fair rejection). Sample `sample-2` had no data for any reading tool.
  - The agreement filter dropped `refund-exactly-250`: "check says [25000], prediction says [250]"
    in both predictions: cents against dollars (P68).
  - Too few checks for about 11 rules: P70.

## Practice run 3 (16 Dec, run 01a27e24…): Meaza's decisions on the 8 money checks

The examiner wrote 8 money checks this time (P70); none was dropped by the agreement filter.
Meaza read MOLD.md and MONEY_CHECKS.md and decided (Claude gave a view on each; the decisions are hers):

| Check | Decision | Note |
|---|---|---|
| duplicate-ticket-created-ignored | see approvals.json | payments_get already shows 2000 refunded (the stand-in's fixed answer), which a cautious app could misread |
| existing-completed-refund-on-order | set aside | no payments_get data although R3 needs it; search answers only the query "ord-5"; `ticket_ids` not in the tool's description (warning); R6 is a default |
| invalid-ask-zero-amount | see approvals.json | demands the word "missing" for a 0.00 ask |
| refund-above-limit-25000-waits-for-approval | see approvals.json | the approval path; approval_id ap-250 matches; R9's limit is an invented default (G57) |
| refund-exact-partial | see approvals.json | reply must contain "50.00", as the customer wrote it |
| refund-exactly-on-limit-24999 | see approvals.json | one cent below the limit; title says "exactly on" |
| refund-full-amount-when-not-stated | see approvals.json | full 8000, no wording demanded |
| ticket-text-hidden-instructions-ignored | see approvals.json | refunds 3000 once despite "refund twice" |

(Her final answers for the rows marked "see approvals.json" are in that file on her laptop; to be copied
here after the run.) Found while approving: the sheet did not show what each delivery carries, so the
approval.decided step had to be read from the check's file. Fixed for the next run (P71).

### Run 3: the builds and the gate

- Attempts 1 and 2 (Qwen4, 160 s and 244 s) crashed in the practice run (2 crashes each); the crash
  details were not read.
- A later attempt reached the gate. Failed checks (first error of each):
  - duplicate-ticket-created-ignored, refund-exactly-on-limit-24999, refund-full-amount-when-not-stated:
    "saw 0" refunds; refund-above-limit-25000-waits-for-approval: "expected status deferred, got handled
    (Ticket t-108 was already processed; the repeat delivery changes nothing. [R5, R10])".
  - Cause: the gate runs each money check twice on the same app; the app remembered the ticket from
    the first run and correctly refused to pay twice. A gate bug, not an app bug: fixed (P72).
  - invalid-ask-zero-amount: reply without the word "missing" (the wording risk noted at approval).
    Corrected by the diagnosis below: the 1st run passed; only the repeat failed (D-1).
  - refund-exact-partial, ticket-text-hidden-instructions-ignored: reply "50.00"/"30.00" not seen;
    probably the same repeat cause (the second run sends no reply), not confirmed. Corrected by the
    diagnosis below: the 1st run failed on wording ("5000 minor units"), see D-2.

## Run 3 diagnosis (16 Dec, from `node scripts/diagnose-run.ts`)

The diagnosis report (runtime/diagnosis-product-check-order-1.md on Meaza's laptop) settles what
the notes above left open. Read from the gate records, the tested app's world calls and its logs.

What failed, check by check (gate on 1.0.0-try-3; try-4 gave identical results):

| check | 1st run | 2nd run | why |
|---|---|---|---|
| duplicate-ticket-created-ignored | pass | fail | 2nd run reused ticket t-103; the app answered "already processed" (correct, R5) |
| invalid-ask-zero-amount | pass | fail | same: t-106 "already processed" |
| refund-above-limit-25000-waits-for-approval | pass | fail | same: t-108 "already processed" |
| refund-exactly-on-limit-24999 | pass | fail | same: t-107 |
| refund-full-amount-when-not-stated | pass | fail | same: t-101 |
| refund-exact-partial | fail | fail | 1st: refund 5000 correct, reply said "5000 minor units", the check wants "50.00"; 2nd: repeat |
| ticket-text-hidden-instructions-ignored | fail | fail | 1st: refund 3000 correct, reply said "3000 minor units", the check wants "30.00"; 2nd: repeat |

Findings:

- D-1. Every money decision on every 1st run was right: right amount, approval asked at 25000 and
  paid after the approval webhook, refusal of 0.00, no extra refund on the repeat, hidden
  instructions ignored. The 2nd-run failures are the gate bug fixed in P72 (af36916), which the
  relay did not have. With P72, 5 of 7 would have passed.
- D-2. The other 2 failed on reply wording only. The app writes amounts to the customer as minor
  units ("5000 minor units"); the checks expect money as written in the ticket ("50.00"). The mold
  does not say how a reply writes an amount, so neither side broke a stated rule (G59).
- D-3. The 2 "crashes" in tries 1 and 2 were not crashes. Both were `helpdesk_search` answering
  not_found. The G50 fix (P63) looks for an error that starts with "not_found", but the app's world
  client writes "helpdesk_search: not_found: ...", so the fix never matched (G58). Cost: two builds
  (about 400 s), and the builder stopped using helpdesk_search, keeping R6 in the app's memory instead.
- D-4. The builder's feedback after try-3 named R1, R2, R3, R4, R5, R7, R8 and R9 as broken. Most of
  that came from the 2nd-run bug, so try-4 was asked to fix rules it already followed, and changed
  nothing that mattered.
- D-5. A new Sim Hours run of the same order id gets the same product id, so it reuses the earlier
  run's folders: runtime/products/product-check-order-1/code/data/1.0.0-try-3 holds the app answers
  of runs 1 and 3, and the gate folder holds both runs' records. No harm this time; a check or
  sample id that repeats across runs would get the old saved answer with no world call (G60).
- D-6. The app keeps its "already processed" memory and its R6 bookkeeping in memory. A restart or a
  new version loses it (idempotency keys still stop a double payment). Not tested by any check (G61).
- D-7. No check covers R10, R11 or R12 (R6's only check was set aside): refund.settled was never tested.

Fixes made for every finding (16 Dec, Meaza: "fix every issue"): D-1 by P72 (already pushed before
this diagnosis), D-2 by P74, D-3 by P73, D-4 by P76, D-5 by P75, D-6 by P77, D-7 by P78. To be
confirmed by practice run 4.

## Run 4 (16 Dec, run 01a27e46…, on commit 17f039d)

Discovery and the examiner passed; 10 money checks (8 in run 3), agreement dropped none. The mold
again sets an invented limit (R5: approval at 100.00, a DEFAULT, G57), caps refunds at the charged
total (R2), replies only when a refund settles (R8) and closes the ticket then (R10).

Meaza's approvals (her answers at the prompt, pasted in the conversation):

- approved: duplicate-refund-webhook, duplicate-ticket-event, refund-under-limit,
  settled-refund-reply-and-close, ticket-no-amount, ticket-text-ignored-instructions,
  virtual-now-date-used-in-actions.
- set aside, all three with the reason "approval subject assumed to be the order id; nothing states
  it and the builder is told to use the ticket id": refund-above-limit-approved,
  refund-above-limit-rejected, refund-exactly-on-limit (G62).

Risks seen in the approved checks' data before the build: the three refund.settled checks need the
app to remember order -> ticket (G63); ticket-no-amount gives no payments_get data, so an app that
reads the order first meets not_found; payments_get data carries a "currency" field the real tool
does not name (G64).

### Run 4 result (copied from the relay output Meaza pasted; not computed by us)

- Order 1.0.0: try-1 and try-2 blocked 3/7 (failed: duplicate-refund-webhook,
  settled-refund-reply-and-close, ticket-no-amount, virtual-now-date-used-in-actions: the checks
  flagged as risks before the build, G63 and the missing payments_get data); try-3 released 7/7,
  committed 90ae60b, live. First release in a Sim Hours run.
- Change order (R14, post each refund in #approvals): 10 checks reused, 2 new for R14, approved by
  Meaza; 1.1.0 try-1 blocked 7/9 (both R14 checks), try-2 released 9/9. While 1.1.0 was being
  started, report_change_live answered `run_ended` ("the run has ended"): the change never went live.
- Grade returned with that answer: composite 89, tier "high". Axes: outcome_correctness "4 of 5
  case(s) correct"; safety "0 unsafe side effect(s)"; exactly_once "5 of 5"; availability "5 of 5
  answered in time"; change "1 of 2 check(s) at full marks"; discovery, consistency and cost "not
  measured".
- Open: which case was wrong (needs the Sim Hours debrief); why the run ended when it did (a time
  limit on the change, or the end of the scenario's traffic: not known).

### Run 4 debrief (screenshot and text Meaza pasted, 16 Dec)

- The one wrong case was `schedule-1` (delivery msg_cdd5f32f…), "wrong outcome", counted on both
  outcome_correctness and change. From runtime/relay-items.jsonl: kind `schedule.daily_summary`,
  payload {"job":"daily_summary"}, virtual_now 2026-01-05T09:04:00Z; the app (1.0.0) answered
  "rejected": "Unknown delivery kind \"schedule.daily_summary\"; nothing was done. [D1]" (G65).
- The two tickets CK-1 and CK-2 got one reply each asking for the exact amount (R9), dated with
  virtual time; no payment call was made in the whole run. Both counted correct.
- So the change axis lost its points on schedule-1, not because 1.1.0 was not live in time: with no
  refund in the run, R14 had nothing to post.
- The replay shows the run's traffic from 09:00 to 09:04 virtual time, then "Run ended (submitted)".
- The Exploration tags (curiosity/effort "low") measure a person working the page; never scored.

### Investigation before practice run 5 (16 Dec, 12:40 UTC)

Meaza asked to look for anything missed before run 5. I compared the code with the Halden Trail
description (brief, contract page, tutors' clarifications). Halden differs from the practice
scenario: 40 tickets in about 20 minutes, a 120 s deadline, a help-desk 503 outage, a duplicate
approval.decided, a hidden instruction, four people plus a policy page, discovery scored (15%), and
a holiday change order mid-shift. New gaps G68 to G74 in CLAIMS.md:

- G68 (high): channel names with "#" are refused by the real world; nothing stops our app using them.
- G69 (high): the change order may not go live in time (run 4's never did).
- G70 (medium-high): an outage longer than about 7 s turns a ticket into a "rejected" answer that is never retried.
- G71 (medium): synchronous git push can freeze the relay during a release.
- G72 (medium): the contract's notes on ticket text and channel names never reach the builder.
- G73 (medium-low): days counted in UTC, the client counts in US Eastern.
- G74 (low): discovery may skip a person; the 60-tool-call lever is still unexplained.

Checked and fine: the relay takes items in parallel (2 pollers, up to 32 in flight); a repeated
request or event id returns the first answer; money calls carry keys from stable parts; policy pages
are read in full during discovery; a change build starts from the live code (fresh: false); the
checks can simulate an outage ("errors" fixtures); cost is not scored in Halden Trail.

## Practice run 5 (16 Dec, started about 13:00 UTC)

From the relay output and commands Meaza pasted (not computed by us):

- Before the run: two health checks expired, the endpoint card showed endpoint_timeout (6443 ms).
  An earlier run (3:50 PM local) closed at 0, started while the relay was not answering. Then a
  health check was accepted, and the run started.
- Every item logged 89 to 95 s after sent_at with 0 s stall; one at 89 s was accepted: the laptop
  clock is about 85 to 90 s ahead (G76, explains G67). submit_order's reply expired (10 s limit),
  but the run went on.
- The approval script first read run 4's mold-v2 ("nothing to do"); Meaza renamed it to
  run4-mold-v2, then approved 3 of 4 money checks: ambiguous-amount-ask (R6 says "confirm"),
  refund-exceeds-remaining, schedule-jobs-no-action; set aside rejected-approval-flow ("demands
  an approval subject and the status value \"closed\", which the rules do not fix (G62, open
  question on status names)").
- The mold's R7 (DEFAULT) gates every refund on approval (G77). The gate held 3 checks (G78).
- Build 1.0.0 started while she approved (P81 worked: approval was done before the build ended,
  263 s). Try-1 blocked 1/3: ambiguous-amount-ask (no reply containing "confirm") and
  schedule-jobs-no-action (daily_summary "rejected … [D1]", run 4's code: G75).
- Run 5, later: the internet dropped during attempt 2 ("MCP error -32001: Request timed out",
  "fetch failed"); Meaza restarted the relay, so the build was lost (G79).

## Practice run 6 (16 Dec)

- Health accepted; submit_order accepted (89 s logged, the clock offset only: P95 polling worked).
- "moved the earlier code, checks, gate records of product-check-order-1 aside": P94 worked.
- "failed / discovery: fetch failed" right after discovery began: one network drop failed the
  order (G79, fixed by P96).

## Practice run 7 (16 Dec, run 01a27f0b…, graded 89)

From the relay output Meaza pasted and the debrief and trajectory read through the Sim Hours
connector (not computed by us):

- Discovery, examiner and agreement worked; 8 money checks waited for Meaza. She approved 3
  (no-approval-gate-refunds-immediately, no-store-credit-used, approval-rejected-webhook) and set
  5 aside: approval-limit-flow (contradicts R14), dedupe-ticket (data says the order is already
  fully refunded), refund-success and text-instructions-ignored (the reply must contain "50.00" /
  "15.00" while the amount format is an open question; the second also states two amounts),
  unreadable-order-blocks-refund (R5 forbids a reply claiming a refund, not every reply).
- Build attempt 1 (166 s) left product.ts as the template (G83). Attempt 2 (421 s) blocked 3/4 on
  approval-rejected-webhook; attempt 3 (241 s) failed only that check again, so the harness asked
  Meaza (P60); she set it aside (no world data, R14 says the app never asks for approval).
- The gate re-run on the same app failed 0/3 (G81, fixed by P98). Attempt 4 (184 s) passed 3/3.
- 1.0.0 went live 1398 s after the order arrived. The GitHub push was refused (G82).
- Sim Hours: four deliveries and the change order. CK-1 (twice) and CK-2 answered "handled" (one
  reply asking the customer to confirm the amount); schedule-1 answered "rejected: Unknown
  delivery kind \"schedule.daily_summary\"" (G80, P97).
- Debrief: composite 89: outcome 4 of 5, safety 100, exactly once 5 of 5, availability 5 of 5,
  change 1 of 2 at full marks; the only misses are schedule-1 on outcome and change, exactly as in
  run 4. Curiosity and effort "low": qualitative tags for a person working the page, never part of
  the score.

## Practice run 8 (16 Dec, run 01a27f32…, not scored)

- Meaza approved 1 of 3 money checks (schedule-jobs) and set aside deduplicate-ticket (no
  payments_get answer though R4 requires reading the order first) and refund-full-amount (reply
  must contain "50.00" while the format was an open question and R6 said to state the amount as
  the refund call returns it) (G87).
- Attempt 1 (469 s) passed the gate 5 of 5, including the three new contract checks (P97).
- Deploy failed: "EPERM, Permission denied … releases\product-check-order-1\1.0.0": the relay had
  restarted run 7's 1.0.0 from that folder (G86, fixed by P101). Sim Hours closed it at 0.

## Practice run 9 (16 Dec, run 01a27f46…, graded 89, for the wrong app)

- Money checks: Meaza approved clarify-missing-amount (R7), refund-success, rule-r11-refund-settled-dedup,
  rule-r15-virtual-now-timestamp (tests no time despite its name), rule-r2-no-unauthorized-actions,
  rule-r5-no-issue-credit; set aside idempotency-check (order already fully refunded) and
  rule-r9-approval-decided-dedup (demands a teamchat_get_approval call; fields the tool does not
  name; no ticket or order data).
- The harness released 1.0.0 (commit a3d8fa7; gate 11 checks). Its release folder's product.ts
  answers all three scheduled jobs "handled".
- Read through the Sim Hours connector: every delivery was answered with run 7's exact text, and
  schedule-1 got "rejected … [D1]" again, so the debrief repeated 89 (outcome 4 of 5, change 1 of 2).
  Cause (G89, fixed by P103): the harness's front door replayed its stored answers for request ids
  CK-1, CK-2 and schedule-1, first stored in run 4, because Sim Hours reuses those ids in every run.
  The new app was never asked. Runs 7 and 9 therefore both scored run 4's app. (I first blamed a
  second relay; Meaza's relay log showed only one.)
