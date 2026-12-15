# Decisions

Every decision in this project is Meaza's. Each entry says what was chosen, the options that were on the table, and why. Open decisions are listed at the end and are not decided until they move up here.

## D1. Who writes the product apps (15 Dec 2026)

**Chosen:** the harness's coding agents write the apps, including Halden Trail for the Wednesday interim.

**Options:** (A) a model answers each delivery directly; (B) we write the refund app ourselves, with rules in code and a model for judgement; (C) the harness's agents write the app.

**Why:** the point of the week is a harness that builds apps; an app written by hand would not count as built by the harness. The app's shape is the same either way: rules in code for routine cases, a model only where judgement is needed (reading what the customer wants).

**Risk accepted:** C is the most work before the interim deadline (Wednesday 20:00 UTC).

## D2. Language (15 Dec 2026)

**Chosen:** TypeScript on Node, the same as Week 1.

**Options:** TypeScript/Node or Python.

## D3. Repository (15 Dec 2026)

**Chosen:** a separate repository for Week 2: `MeazaTadele/Week-2_The-Verified-Delivery-Harness`.

**Options:** a new repository, or a folder in the Week 1 repository.

## D4. Where the harness runs (15 Dec 2026)

**Chosen:** Meaza's own laptop, reached by Sim Hours through an https tunnel. Test the tunnel early.

**Options:** a free cloud machine (Oracle Cloud Always Free looked like the only always-on free option: needs card verification, free capacity is often unavailable, and all setup is ours); Render's free tier (sleeps after 15 minutes idle and takes about a minute to wake, too slow for a 5-second `describe`); laptop with a tunnel.

**Why:** the least setup before the interim. The sandbox run (Final 2) runs on Sim Hours' own machines, so hosting only matters for the interim and Friday runs.

**Risk accepted:** the laptop must stay on and online for a whole run.

## D5. How each product version runs (15 Dec 2026)

**Chosen:** one Node process per released version, each on its own port, so the old and new versions can run side by side during a change. Each app process gets only the access it needs.

**Options:** a process per version, or a Docker container per version.

**Why:** satisfies the deployment rubric (routing by version, repeats handled, switch keeps serving, each delivery tagged with its version), and probably fits the Final 2 sandbox better, where Docker inside a container may not be allowed (not verified).

**Condition Meaza set:** the app must have access only to what it needs. For example: no harness keys, no model keys it does not use, no access to the hidden checks.

## D6. The harness's own identity on GitHub (15 Dec 2026)

**Chosen:** a GitHub App installed on a free GitHub organization that Meaza creates. The harness creates product repositories, issues and commits as that App.

**Options:** a GitHub App on an organization, or a second "bot" GitHub account.

**Why:** the brief's own example; repositories and issues show clearly as made by the harness (the "Build and traceability" row gives a 1 if a person made them); tokens are short-lived and limited. An organization because community reports say a GitHub App cannot create repositories in a personal account (reports disagree; not verified, to be tested).

## Open decisions

- How stages are routed (a simple per-stage table, the Week 1 plugin, or an improved Week 1 router).
- Which coding agent the harness drives to write the apps.
- Models for each stage, for discovery and for the examiner (free tiers only).
- Where the hidden checks live, and when in the pipeline they are written.
- A cut-off time on Wednesday for deciding a fallback for the interim run, if the agent-built app is not ready.
