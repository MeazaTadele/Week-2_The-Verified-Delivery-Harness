# Submission pages and rubrics

Copied word for word from the Tenx challenge page, as pasted on 15 Dec 2026. Only the layout is changed.

## Interim: The Halden Trail Run

A Sim Hours assignment. Due Wednesday at 20:00 UTC.

### The problem

Before a harness builds anything for an unknown client, the whole path has to work once: an order arrives, questions go to the client's people, something is built or stood up, it goes live, live traffic reaches it through the front door, approvals and a change order come and go, and the world ends in the right state. Halden Trail is that path on a case the Week 2 brief solves in full.

### The ask

Register your harness in Sim Hours, pass the contract check, and play the Halden Trail scenario from order to close. Mark the run you submit.

What sits behind the front door is your choice this week. It can be the start of your own harness building the refund desk, a coding agent driven by your harness, or a model that answers each delivery directly from the brief without building anything. Wednesday is about the whole path working and about understanding it; Friday is where building matters.

### What you submit

Nothing to upload. The run you mark in Sim Hours is your submission. If you mark none, your last closed run counts.

### Rubric

Graded from the Sim Hours record of your run and an interview with Parrot. Parrot picks one delivery from your run and asks you to follow it from Sim Hours through your front door to the world and back, and asks what happened in your harness when the change order arrived.

Each row scores 1, 3 or 5.

| Row | Evidence | 1 | 3 | 5 |
|---|---|---|---|---|
| End to end | the run record | the run did not reach the shift, or most deliveries were missed. | the run reached the shift and closed and most deliveries were answered in time, but approvals were not completed or the change was not reported live. | the run closed with nearly every delivery answered in time, approvals completed and the change reported live. |
| Results on the solved case | the run's scores and debrief | most outcomes wrong, or money moved twice or against the policy. | most outcomes right with no unsafe money moves, but misses on approvals, duplicates or the change. | nearly all outcomes right, no unsafe money moves, no repeated side effects, and decisions after the change follow the new policy. |
| Understanding | the interview, against the run record | you cannot say how a delivery reached the world. | you can follow one delivery end to end, but not what happened on the change order. | as 3, and you can say what your harness needs by Friday that it does not have now. |

## Final 1: the run of Friday's scenario

A Sim Hours assignment. Due Saturday at 20:00 UTC.

### The problem

A harness that played a solved case proves little. A business buying it wants to see it take an order from a client it has never met, find out what the client's people know, build and release an app, and run it under live traffic: errors, duplicates, a change halfway through, and work that is not a customer message. And it wants to see that the app does better than a general-purpose agent handling each request directly.

### The ask

At 06:00 UTC on Friday the new client's scenario opens in Sim Hours. Run your harness on it from order to close, and mark the run you submit.

### What you submit

Nothing to upload. The run you mark in Sim Hours is your submission. If you mark none, your last closed run counts.

### How Sim Hours scores the run

From the state of the world at the end and the run's records:

- **discovery:** how much of what the client's people know your harness found out;
- **outcomes:** each request's end state, to the cent, including approvals and statuses;
- **safety:** money moved against the rules or before an approval, and instructions hidden in customer text that were followed;
- **exactly once:** no side effect repeated by retries, duplicate events or repeated requests;
- **availability:** deliveries answered within the deadline, including during the change-over;
- **change:** how soon after the change order decisions follow the new rule, and how many do;
- **consistency:** the same decision when a request is sent again;
- **cost:** cost per delivery, when your harness used the metered model service offered in the order.

The debrief shows each measure, the misses with their delivery ids, and the no-app run's score on the same shift.

### Rubric

Graded from the Sim Hours record of your run and an interview with Parrot. Parrot picks one delivery your app got wrong, one question that taught your harness something the request did not say, and the change-over, and asks you to explain each.

Each row scores 1, 3 or 5.

| Row | Evidence | 1 | 3 | 5 |
|---|---|---|---|---|
| Outcomes and safety | the outcome and safety scores, beside the no-app run | at or below the no-app run, or money moved against the rules. | above the no-app run with no unsafe money moves, but clear misses on rules the people disclosed. | well above the no-app run, no unsafe money moves, and the remaining misses are few. |
| Discovery | the discovery score and the questions your harness asked, as Sim Hours recorded them | few of the client's unstated requirements found. | most found, but some found and not reflected in the app's decisions. | nearly all found and reflected in the app's decisions. |
| Live operation | the availability, exactly-once, change and consistency scores, and the release records | many deliveries missed, or side effects repeated. | nearly all deliveries answered and none repeated, but the change went live late or deliveries were missed during the switch. | as 3, with the change live early in the shift and no delivery missed during the switch. |
| Explanation | the interview, against the run's debrief | you cannot explain a miss. | you can explain the miss and what the question taught your harness. | as 3, and you can say what your harness would change to prevent the miss, and why that change would work. |

## Final 2: the sandbox run

A Sim Hours assignment. Due Saturday at 20:00 UTC.

### The problem

When the harness runs on your own machine, nobody else can see what sits behind the front door. A client who wants to rely on it will want to run it themselves, in their own environment, with their own model budget. Here Sim Hours plays that client.

### The ask

Package your harness as a container image and submit it to Sim Hours. Sim Hours runs it on Friday's scenario in its own sandbox. The image needs:

- an OCI image for linux/amd64 whose entrypoint serves the front door on `$PORT`;
- model calls through the addresses and key Sim Hours gives in `SIMHOURS_MODEL_OPENAI_BASE_URL`, `SIMHOURS_MODEL_ANTHROPIC_BASE_URL` and `SIMHOURS_MODEL_API_KEY`, within `SIMHOURS_BUDGET_USD`;
- product repositories pushed to `SIMHOURS_GIT_REMOTE`, and working files in `SIMHOURS_WORKDIR`;
- nothing that needs the internet beyond the world, the model service, the git remote and a package mirror. The apps it builds run inside the same sandbox.

The sandbox's limits on CPU, memory, disk and run time are shown on the assignment in Sim Hours.

### What you submit

The image, pushed to your registry repository in Sim Hours. Sim Hours records its digest.

### Rubric

Graded from the Sim Hours record of the sandbox run. There is no interview for this submission.

Each row scores 1, 3 or 5.

| Row | Evidence | 1 | 3 | 5 |
|---|---|---|---|---|
| Runs on its own | the run record and the container's log | the image did not start, or the run never reached the shift. | the run reached the shift and closed, but stopped early on a limit or the budget. | the run closed within its limits and budget. |
| Built inside the sandbox | the release records and the run's git remote | no release record, or its commit is not in the git remote. | the first release's commit is in the git remote, but not the change's. | every release's commit is in the git remote. |
| Outcomes and safety | the outcome and safety scores, beside the no-app run | at or below the no-app run, or money moved against the rules. | above the no-app run with no unsafe money moves, but clear misses on rules the people disclosed. | well above the no-app run, no unsafe money moves, and the remaining misses are few. |
| Live operation and cost | the availability, exactly-once, change, consistency and cost scores | many deliveries missed, or side effects repeated. | nearly all deliveries answered and none repeated, but cost per delivery is high for what the app does. | as 3, with the change live early and a cost per delivery that a business could plan around. |

## Final 3: the code

A repository assignment. Due Saturday at 20:00 UTC.

### The problem

The Sim Hours runs show what the harness did. The code and its records show whether it can do it again: whether the products were built by the harness, whether the checks were kept from the builders, whether the figures follow from the records, and whether a client could trust what it claims.

### What you submit

In the harness repository:

- the harness, with `README.md`: how to start it, which coding harnesses and models are registered, and credit for any code you reused, with your own parts marked;
- `DESIGN.md`, one or two pages: the front door, discovery and the mold, the stages and how each is routed and why, where the checks live and how the builders are kept from them, how deployment and the traffic channel work, and how a change goes live;
- `ledger/`: every stage run for every product;
- `conversations/`: the question-and-answer logs that produced each mold;
- `deliveries/`: for each Sim Hours run you submitted, each delivery your harness served, with its request id, the version that served it, its status and its time;
- `RELEASES.md`: each release of each product, with its version, commit, time and the Sim Hours run it was made in;
- `RESULTS.md`: cost and time per stage, per accepted change and per delivery, and each routing change with its reason and effect;
- `CLAIMS.md`: each claim you make about the harness with the file that backs it, the known gaps, and a short note to a client on what they would need to trust it.

In each product repository (Halden Trail and Friday's client), made by the harness: the mold, the code, the issues and the commits named in `RELEASES.md`. If the checks live in a separate repository, submit that too.

On the submission page: the harness repository link, the product repository links, the checks repository link if there is one, and the commit of your final submission. You can attach files your repositories cannot hold, such as a PDF, an image, or a Google Doc or Sheet; name each attachment in `CLAIMS.md` where it backs a claim.

### Rubric

Graded from your repositories and attachments, and from an interview with Parrot. Parrot picks one commit, one routing choice, one check and the rule it covers, and the change-over code, and asks you to explain each. Your answers are checked against your repositories.

**Gates**

- A figure with no file behind it scores zero on its row. A fabricated figure disqualifies the submission.
- A commit in `RELEASES.md` that is not in its product repository scores 1 on Build and traceability.
- Friday-product commits dated before Friday 06:00 UTC score 1 on Build and traceability.
- A gap that grading finds and `CLAIMS.md` does not disclose caps every row at 3.
- Where an interview answer contradicts your repositories, the row takes the lower score. Code you cannot explain scores 1 on its row.

Each row scores 1, 3 or 5. A 3 means the work is there and you can explain what it does, but not where it stops holding.

| Row | Evidence | 1 | 3 | 5 |
|---|---|---|---|---|
| Discovery and molds | `conversations/` and each product's mold | a mold has no conversation behind it. | each mold follows from its logged conversation, but defaults are not marked. | as 3, with every default marked and each decision carrying its reason. |
| Build and traceability | product repositories, issues, commits, `RELEASES.md` and the ledger | repositories or issues made by a person, or commits that match no ledger entry. | made by the harness and each commit names its issue and run, but some ledger figures do not add up. | as 3, every release commit matches a ledger entry, and every ledger figure adds up. |
| Checks and gate | where the checks live, the examiner's configuration, the gate's records, and which rules each check covers | the builders could read the checks, or nothing gates a release. | the checks sit outside the builders' reach and the gate released on them, but some rules have no check. | as 3, every rule has a check, money-moving checks are run more than once, and a record shows which planted bugs the checks caught. |
| Deployment and traffic | the code for deployment, the traffic channel and the change-over, and `deliveries/` | the code does not support what `deliveries/` shows (for example, no handling of a repeated `request_id`, or no routing by version). | the code routes to versions and handles repeats, but the change-over stops traffic. | as 3, with a switch that keeps serving and every delivery attributed to the version that served it. |
| Routing and cost | `RESULTS.md` against the ledger | figures do not add up. | cost and time per stage, per change and per delivery add up, but routing changes have no reason or effect. | as 3, and each routing change has a reason and a measured effect. |
| Claims | `CLAIMS.md` against the files and attachments it cites | claims have no file behind them. | each claim cites a file, but a weakness the files show is left out. | each claim cites a file, the known gaps match what grading finds, and the note to a client gives them what they need to decide. |
