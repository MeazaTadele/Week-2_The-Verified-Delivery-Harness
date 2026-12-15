# Rubric check, 15 Dec 2026 (evening)

Written after pipeline trial 14, the first trial that released an app. Sim Hours could not be
reached from the cloud session (its sign-in had expired), so no practice run was made.
This is a reading of the code and the trial records against the brief's rubrics. Where it says
"likely", it is a judgement, not a measurement.

## What trial 14 showed (runtime/try-pipeline/2026-12-15T20-33-46-926Z, not committed)

- The whole path ran once on our own practice client (Copperleaf Books, not Halden Trail):
  order, discovery, mold, examiner, agreement filter, build, practice run, gate, commit, deploy,
  live, two deliveries answered with `served_by_version: 1.0.0`.
- Version 1.0.0: released on build attempt 2 (5 of 5 checks), about 10 minutes after the order.
- Change order (1.1.0): attempt 1 blocked (4 of 5), attempt 2 built in about 7 minutes, then the
  session restarted and the trial was killed about 22 minutes after the order. It never went live.

## Did we build it right? (verification)

| # | Finding | Rubric row it touches | Evidence |
|---|---|---|---|
| V1 | A change order took more than 20 minutes and did not go live. The Halden shift is about 20 real minutes. If that holds in the real run, the change is reported late or never | Interim: End to end, Results ("decisions after the change"). Final 1: Live operation | trial 14 log, 587 s to 1310 s+ |
| V2 | The pipeline waits for Meaza to approve money checks on the change order too. Mid-shift, that wait adds to V1 and needs her at the laptop | Same as V1 | src/pipeline.ts, step 4 |
| V3 | Weak examiner checks still block good builds: a customer message of one word ("damaged") that the judge reads as "unclear"; an order with no lines that expects a refusal. Each costs a build attempt (4 to 7 minutes) | Checks and gate | cases r15-refund-error, r4-r13-approval-required, reject-after-21-days |
| V4 | The practice run counts "not found" on reads a sample never set up as crashes, and sends that to the builder as something to fix | Checks and gate (feedback quality) | products/.../code/FEEDBACK.md, 1.1.0 attempt 2 |
| V5 | An app mistake: with no order id it used the ticket id as the order id | Outcomes | same FEEDBACK.md |
| V6 | The D13 quiz on worked examples and the mutation filter are not in the pipeline; no record shows which planted bugs the checks catch | Final 3 Checks and gate: a 5 needs that record | grep: src/pipeline.ts has no mutation step; CLAIMS G38 |
| V7 | Halden's ten worked examples (E1 to E10) are not turned into checks | Checks and gate ("every rule has a check") | CLAIMS G22 |
| V8 | Final 3 files not there yet: RELEASES.md, RESULTS.md, ledger/, conversations/, deliveries/. The data is written under runtime/ but not exported | Final 3: Build and traceability, Routing and cost | repo root listing |
| V9 | The product repository on GitHub was not part of any full trial (no bot token in the cloud) | Final 3: Build and traceability | trial 14 log, 165 s |
| V10 | Checked and withdrawn: Qwen4 builds first and Kimi stays in the builder chain by P45, so `describe` and pi/models.json match the records | none | DECISIONS.md P45 |

What works and is evidenced: the front door passes all 9 contract rules; repeats return the first
answer; deliveries name the version that served them; the builder cannot read the hidden checks
(pi/fence.ts keeps it inside the product folder, no shell); builder and examiner come from
different model families; money checks run twice; the mold marks every default with its reason.

## Did we build the right product? (validation)

| # | Finding |
|---|---|
| R1 | Every full trial so far used our own client, Copperleaf. Nothing has run against Halden Trail's people, rules (R1 to R12), cents amounts, kits, label fee or holiday change. The first time the harness meets Halden is a graded attempt, unless the practice scenario is run first |
| R2 | The trial mold looked right for its client: each rule names its source; defaults say who was asked and why a default was chosen. That matches the Discovery row's "5" description, for one client |
| R3 | Judgement edge: the app treated "unclear" as "not refundable" and told the buyer "we cannot refund this". For Halden, R9 (missing order) says ask the customer and do nothing else, and R11 says hand to a person. A wrong "no" to a customer is an outcome miss |
| R4 | `handled` vs `rejected` for a polite decline is still our guess (G33) |

## Likely interim scores if nothing changes (a judgement)

- End to end: likely 3 (shift reached and closed, but the change may not go live in time).
- Results: likely 3 at best for the same reason; decisions after the change would follow the old policy.
- Understanding: depends on Meaza's interview.
