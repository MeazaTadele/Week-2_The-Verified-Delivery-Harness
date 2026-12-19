// The examiner (brief item 5; decisions D8, D9, D10): writes the checks from the mold.
//
// It is a different model from the builders and it never sees code. Its input pack holds:
//   the mold's rules, decisions and success measures; the kinds of delivery;
//   the world's tools and their input schemas; how a check case is written; and examples.
// It answers with check cases as data. Each case is validated; invalid ones are set aside
// with the reason, never silently dropped. Valid cases are written to the checks store,
// a folder the building agents are never given (where exactly it lives is still open).

import { isChangingTool, type PublishedTool } from "./stand-in-world.ts";
import { isEmptyAnswer, toolsWithContent, type WorldSample } from "./world-samples.ts";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { CheckCase } from "./checks/case.ts";
import { addUsage, parseJsonReply, type ChatFn } from "./llm.ts";
import { contractKindsFor, toolNotesFor, type Mold } from "./mold.ts";
import type { Usage } from "./ledger.ts";

export type ExaminerInput = {
  mold: Mold;
  tools: { name: string; description?: string; inputSchema: unknown; outputSchema?: unknown }[];
  fixturesFormat: string; // how the world's starting data is described for this world
  examples?: unknown[]; // worked examples, e.g. from the scenario's brief
  examiner: ChatFn;
  storeDir: string; // the checks store for this product and mold version
  // A change order (G49, P66): checks for unchanged rules are reused, so the examiner writes checks
  // only for these rule ids, and must not reuse the ids in takenIds.
  focusRules?: string[];
  takenIds?: string[];
  // Real answers of the world's list tools and the pages they name (P108): copied into fixtures so
  // a check never fakes the client's policy as empty.
  worldSamples?: WorldSample[];
};

export type ExaminerResult = { cases: CheckCase[]; samples: CheckCase[]; rejected: { case: unknown; reason: string }[]; adjusted: { id: string; note: string }[]; usage: Usage;
  // Fields a check's data uses that the tool's description does not name (G54): shown to Meaza.
  warnings: Record<string, string[]> };

const EXAMINER_RULES = `You are an independent examiner. You write checks that decide whether an app follows its client's rules. You never see the app's code.
Write at least one check per rule, including boundary cases (exactly on a limit, one cent or one day over), duplicate events, and anything where money moves.
Every check has exactly these fields: "id", "title" (one short sentence a person can read), "rules", "money", "fixtures", "steps", "expect".
- fixtures: the world's data before the check, written as fixtures_format says;
- steps: deliveries sent to the app, in order: {"kind","payload","virtual_now","expect_status"?};
- expect: what the app must have done in the world (only calls that change something are recorded, so never expect a read such as a "get"): {"tool","match":{argument: value or {"contains": "text"}},"times"}; times 0 means it must not happen.
Match only what the rules decide: amounts, ids of the order, line and ticket, statuses, and rule ids cited in text. Never match "idempotency_key" (the app chooses its own keys). For text the app writes, use {"contains": "..."} with a rule id or a short key word, never a whole sentence. Demand a word in a reply only if the mold says the reply must say it; otherwise match only the ticket. An amount in a reply is written the way people write money, the main unit with two decimals ("50.00" for 5000 cents), because the app is told to write it that way.
Statuses (the app's answer to the delivery): "handled" means the app finished its work, including declining politely, asking the customer for details or handing to a person; "deferred" means the app is waiting, for example for an approval; "rejected" means the delivery itself could not be processed. Use "expect_status" only where the rules make the status clear.
Dates: every rule about days uses the delivery's virtual_now; set virtual_now and the dates in the fixtures so the day count is exactly what you are testing.
A repeated delivery or a repeated event must change nothing a second time: expect each change once.
Expect a call only when a rule requires it in that situation. Never demand a reply wording, a channel, a status or any other name that the mold does not state: a check may ask only for what the client's people said.
Approval limits: when a rule says money above a limit waits for a person's approval, write money checks on BOTH sides of the limit: one exactly on the limit (doing what the rule says for exactly that amount), and one above it that expects the approval request once and NO payment; then, in the same check, a further step delivers the approval decision (approved) and the payment is expected exactly once.
Approval decisions: the "subject" of an approval.decided step is what the app wrote in its approval request, and the app is told to put the ticket id there. So in an approval.decided step use the ticket id as "subject", and never demand a particular subject (or any other free text) in the approval request's match.
Later steps: when a step needs something the app learned earlier (which ticket an order or a refund_id belongs to), the fixtures must let the app read it from the world, for example a search response that finds the ticket by the order id, or the refund's result naming its id. The app is told to decide from the world, not from what it remembers.
Webhook data uses the contract's exact shapes (contract_kinds in the message): a completed refund.settled has "status": "settled".
Follow contract_tool_notes: channel names never start with "#" (write "refund-approvals"); a helpdesk_get_ticket answer puts the customer's message in the top-level "text".
Scheduled jobs: for every schedule.<name> kind in delivery_kinds, write a check that sends it with the contract's payload and expects what its rule says (with no work stated: status "handled" and no changing call).
Customer messages in the data are realistic sentences that say what the rules need to know (the item, the reason, the amount asked for), never one word such as "damaged".
Set up every reading the app needs before it acts (P132, G115): for every order whose money the check expects to move, answer that order's payment reading (for example payments_get) with what was paid and refunded; for every reply or status change the check expects, make the ticket findable (the delivery names it, or a search answer lists it). An app that cannot read the order must pay nothing, and an app that finds no ticket cannot reply, so such a check fails every correct build.
Amounts paid for part of an order (P127, G113): when a rule pays for one item (a meal, a product, a line), the check's data must show that item with its own price, in the fields the world's order data has for items (see world_samples), and the expected amount is that item's price. Never expect the order's total for one item unless a rule says the whole order is paid. If the world's data has no price for single items, write no amount in the match (match the order and ticket only).
To check an amount in a reply, match it as the reply would write it with two decimals (for example "80.00"), never a bare number that other amounts also contain.
Set "money": true when money moves or an approval is asked for. "rules" lists only the rule ids the check really tests (usually one to three), not every rule that is touched on the way. "id" uses lower case letters, digits and hyphens.
Shape of one check:
{"id":"exactly-on-limit","title":"Refund exactly on the limit needs no approval","rules":["R2"],"money":true,"fixtures":{...},"steps":[{"kind":"ticket.created","payload":{...},"virtual_now":"2026-01-01T10:00:00Z","expect_status":"handled"}],"expect":[{"tool":"...","match":{...},"times":1}]}
Also write 3 practice samples in "samples", in the same shape. They are shown to the app's builder so it learns what the deliveries and the world's data look like, and they are never used to decide a release. Make each sample a different situation from every check (other ids, amounts and dates), and cover the main kinds of delivery.
Reply with JSON only: {"cases":[...],"samples":[...]}`;

export function inputPack(input: Omit<ExaminerInput, "examiner" | "storeDir">): string {
  const { mold } = input;
  return JSON.stringify(
    {
      client: mold.client_name,
      purpose: mold.purpose,
      rules: mold.rules.map((r) => ({ id: r.id, text: r.text })),
      decisions: mold.decisions.map((d) => ({ id: d.id, text: d.text })),
      success: mold.success.map((s) => ({ id: s.id, text: s.text })),
      delivery_kinds: mold.delivery_kinds,
      contract_kinds: contractKindsFor(input.tools.map((t) => t.name)),
      contract_tool_notes: toolNotesFor(input.tools.map((t) => t.name)),
      world_tools: input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema, output_schema: t.outputSchema })),
      fixtures_format: input.fixturesFormat,
      examples: input.examples ?? [],
      ...(input.worldSamples?.length ? {
        world_samples: input.worldSamples,
        world_samples_note: "Real answers from the client's world right now (reading tools only). When a check's fixtures answer one of these tools, copy the real answer's shape and real text (for example the policy pages and every clause, with their numbers and limits), and change only the one thing the check tests. Never answer these tools with an empty result: the rules depend on what they say. Base each check's expected outcome on what these real answers say (for example the real approval limit and return window).",
      } : {}),
      ...(input.focusRules ? { focus_rules: input.focusRules, note: "This is a change order. The other rules already have checks: write checks ONLY for the rules in focus_rules (they are new or changed), and do not use the ids in taken_ids.", taken_ids: input.takenIds ?? [] } : {}),
    },
    null,
    2,
  );
}

// How a check's starting data is written for the stand-in world (D20). Passed as fixturesFormat.
export const STAND_IN_FIXTURES = `The checks run in a stand-in world made from the tools listed in world_tools.
"fixtures" says what the world's tools answer during the check:
  {"responses": [{"tool": "<a reading tool>", "match": {<argument>: <value>}, "result": {<what it returns, in its output_schema's shape>}}],
   "errors": [{"tool": "<tool>", "match": {...}, "error": "<error text, e.g. 503 service unavailable>", "times": 1}]}
- Give a response for every reading tool the app needs for the situation (the ticket, the order, the customer's history, ...).
  Use the exact field names and units of the tool's output_schema (amounts in the units the schema says, e.g. cents).
- "match" picks which call a response answers (e.g. {"order_id": "A-1001"}); leave it {} to answer every call of that tool.
- A tool that takes an idempotency_key changes something; it answers {"ok": true} unless you give a response for it.
  Give one when the app needs its answer (e.g. an approval request returning {"approval_id": "ap-1"}).
- Use only fields that the tool's output_schema or description names. Never invent a field or a
  yes/no flag the tool does not name (for example "can_refund"): the app is written against the real
  tool and can never see it. If a rule depends on something no reading tool shows, set it up through
  what the app can observe, such as a call that is refused (an entry in "errors").
- "errors" makes matching calls fail first (an outage, or a service refusing), then work. Keep an outage to "times" 3 or less: the app retries for about 25 s; a longer outage makes it answer "deferred" and try the whole delivery again later (G70).
- A reading call with no response fails with not_found, as a missing record would.`;

export async function examine(input: ExaminerInput): Promise<ExaminerResult> {
  // A check may cite a rule or one of the client's recorded decisions (D1, D2, ...): both are in the mold.
  const ruleIds = new Set([...input.mold.rules.map((r) => r.id), ...input.mold.decisions.map((d) => d.id)]);
  const readingTools = input.tools.filter((t) => !isChangingTool(t as PublishedTool));
  const reading = new Set(readingTools.map((t) => t.name));
  // For each reading tool, the names of its inputs (e.g. helpdesk_get_ticket -> ["ticket_id"]).
  const readingInputs = new Map(readingTools.map((t) => [t.name, Object.keys(((t.inputSchema as { properties?: object }).properties ?? {}))]));

  const moldText = JSON.stringify([input.mold.rules, input.mold.decisions, input.mold.success, input.mold.delivery_kinds]).toLowerCase();

  // One call; if many checks are rejected, or no sample survives, one more call with the reasons
  // named (P43). Since practice run 2 (16 Dec, P70) the checks of every try are kept together:
  // a later try writes checks only for the rules still without one and redoes the rejected ones,
  // instead of rewriting everything and keeping only the better of two answers. Up to 3 tries.
  let best: { cases: CheckCase[]; samples: CheckCase[]; rejected: ExaminerResult["rejected"]; adjusted: ExaminerResult["adjusted"]; warnings: ExaminerResult["warnings"] } | null = null;
  const kept: CheckCase[] = [];
  let keptSamples: CheckCase[] = [];
  const allRejected: ExaminerResult["rejected"] = [];
  const allAdjusted: ExaminerResult["adjusted"] = [];
  const allWarnings: ExaminerResult["warnings"] = {};
  let usage: Usage = { input_tokens: 0, output_tokens: 0 };
  let retryNote = "";
  let lastGaps = Number.POSITIVE_INFINITY; // rules and delivery kinds without a check after the last try
  const readErrors: string[] = [];
  const realContent = toolsWithContent(input.worldSamples ?? []);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const reply = await input.examiner(
      [
        { role: "system", content: EXAMINER_RULES },
        { role: "user", content: inputPack(input) + retryNote },
      ],
      { json: true },
    );
    usage = addUsage(usage, reply.usage);
    let parsedReply: { cases?: unknown[]; samples?: unknown[] };
    try {
      parsedReply = parseJsonReply(reply.text) as typeof parsedReply;
    } catch (error) {
      readErrors.push(`${(error as Error).message} (reply of ${reply.text.length} characters, ${reply.usage.output_tokens} tokens)`);
      retryNote = `\n\nYour last reply could not be read (${(error as Error).message}). Reply with the JSON object only.`;
      continue;
    }
    const rejected: ExaminerResult["rejected"] = [];
    const adjusted: ExaminerResult["adjusted"] = [];
    const warnings: ExaminerResult["warnings"] = {};
    const taken = [...(input.takenIds ?? []).map((id) => ({ id }) as CheckCase), ...kept, ...keptSamples];
    const newCases = acceptCases(parsedReply.cases ?? [], ruleIds, rejected, adjusted, taken, reading, readingInputs, moldText, input.tools, warnings, attempt < 3 ? realContent : new Set());
    // On the last try a faked-empty policy is kept with a warning rather than leaving no checks (P108).
    if (attempt === 3) for (const c of newCases) if (fakesReal(c, realContent).length) (warnings[c.id] ??= []).push(`its data answers ${fakesReal(c, realContent).join(", ")} with an empty result although the real world has content: read its expected outcome carefully`);
    // Samples may not reuse a check's id (P40).
    const newSamples = acceptCases(parsedReply.samples ?? [], ruleIds, rejected, adjusted, [...taken, ...newCases], reading, readingInputs, moldText, input.tools, {}, attempt < 3 ? realContent : new Set()).map((c) => ({ ...c, id: c.id.startsWith("sample-") ? c.id : `sample-${c.id}` }));
    kept.push(...newCases);
    if (newSamples.length > keptSamples.length) keptSamples = newSamples;
    allRejected.push(...rejected);
    allAdjusted.push(...adjusted);
    Object.assign(allWarnings, warnings);
    const cases = kept;
    const samples = keptSamples;
    best = { cases, samples, rejected: allRejected, adjusted: allAdjusted, warnings: allWarnings };
    const offered = (parsedReply.cases ?? []).length + (parsedReply.samples ?? []).length;
    // Rules no kept check covers. A small model can write 3 checks for 15 rules (Gemini Flash-Lite
    // on 15 Dec night), so fewer than half covered also earns the second try, naming the gaps.
    const wanted = input.focusRules ?? input.mold.rules.map((r) => r.id);
    const uncovered = wanted.filter((id) => !cases.some((c) => c.rules.includes(id)));
    const fewCovered = uncovered.length * 2 > wanted.length;
    // Every rule and every kind of delivery should have a check (D-7): in practice run 3 nothing
    // tested R10, R11 or R12, and no check ever sent refund.settled. Another try is asked while
    // something is still untested AND the last try closed a gap; a rule no world action can show
    // (for example "use only the virtual clock") would otherwise cost tries for nothing.
    const kinds = input.focusRules ? [] : input.mold.delivery_kinds.map((k) => k.kind);
    const untestedKinds = kinds.filter((k) => !cases.some((c) => c.steps.some((st) => st.kind === k)));
    const gaps = uncovered.length + untestedKinds.length;
    const closingGaps = gaps > 0 && gaps < lastGaps;
    lastGaps = gaps;
    // The riskiest rule must have its own check: in practice run 1 no check asked for an approval
    // although the mold had an approval limit (P62).
    const noApprovalCheck = needsApprovalCheck(input) && !hasApprovalCheck(cases, input.tools);
    if (rejected.length * 2 <= offered && samples.length > 0 && !fewCovered && !noApprovalCheck && !closingGaps) break;
    retryNote = `\n\nThese checks are already accepted and kept: ${kept.map((c) => c.id).join(", ") || "none"}. Do not repeat them or their ids. Write NEW checks for what is missing below, and fix the rejected ones${samples.length ? "" : ", plus 3 samples"}:\n${rejected.map((r) => `- ${(r.case as { id?: string })?.id ?? "(no id)"}: ${r.reason.slice(0, 200)}`).join("\n")}${samples.length ? "" : "\n- no usable practice sample"}${uncovered.length ? `\n- these rules have no check at all: ${uncovered.join(", ")}. Write at least one check for EACH of them that a world action can show; skip a rule no call to the world could reveal.` : ""}${untestedKinds.length ? `\n- no check sends these deliveries: ${untestedKinds.join(", ")}. Write a check that sends each of them (as a step after what makes it possible, for example the refund it settles).` : ""}${noApprovalCheck ? "\n- no check asks for an approval, although the rules set an approval limit: write a check above the limit that expects the approval request and no payment, then the payment once after approval.decided." : ""}`;
  }
  // The reasons are kept: in trial 13 they were thrown away, and the cause (a reply cut off at the
  // model's token limit, C12) had to be found by running it again.
  if (!best) throw new Error(`the examiner's replies could not be read twice: ${readErrors.join(" | ")}`);
  const { cases, samples, rejected, adjusted, warnings } = best;

  rmSync(join(input.storeDir, "samples"), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  mkdirSync(join(input.storeDir, "samples"), { recursive: true });
  for (const c of samples) writeFileSync(join(input.storeDir, "samples", `${c.id}.json`), JSON.stringify(c, null, 2) + "\n");
  rmSync(join(input.storeDir, "cases"), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  mkdirSync(join(input.storeDir, "cases"), { recursive: true });
  for (const c of cases) writeFileSync(join(input.storeDir, "cases", `${c.id}.json`), JSON.stringify(c, null, 2) + "\n");
  writeFileSync(
    join(input.storeDir, "examiner-output.json"),
    JSON.stringify({ at: new Date().toISOString(), mold_version: input.mold.version, accepted: cases.map((c) => c.id), samples: samples.map((c) => c.id), rejected, adjusted, warnings }, null, 2),
  );
  writeFileSync(join(input.storeDir, "field-warnings.json"), JSON.stringify(warnings, null, 2) + "\n");
  return { cases, samples, rejected, adjusted, warnings, usage };
}

// Does the mold set an approval limit, and does the world have a tool to ask for one? (P62)
export function needsApprovalCheck(input: Pick<ExaminerInput, "mold" | "tools">): boolean {
  const text = JSON.stringify([input.mold.rules, input.mold.decisions]).toLowerCase();
  return /approv/.test(text) && input.tools.some((t) => /approval/i.test(t.name) && isChangingTool(t as PublishedTool));
}
export function hasApprovalCheck(cases: CheckCase[], tools: ExaminerInput["tools"]): boolean {
  const ask = new Set(tools.filter((t) => /approval/i.test(t.name) && isChangingTool(t as PublishedTool)).map((t) => t.name));
  return cases.some((c) => c.expect.some((e) => ask.has(e.tool) && e.times >= 1));
}

// The ids in a check's deliveries that a reading tool takes but no fixture answers.
// An id that the check's own data hands out (for example an approval_id returned by the approval
// request, then named by approval.decided) is not missing: it comes from the world within the check.
// Practice run 2 (16 Dec) lost its approval-path check to this rule before (P69).
// Every (key, value) pair inside a value, at any depth: a delivery may wrap its fields, as the
// contract check's refund.settled does ({"data": {"order_id": ...}}) (P132).
export function pairsIn(value: unknown, out: [string, unknown][] = []): [string, unknown][] {
  if (Array.isArray(value)) for (const v of value) pairsIn(v, out);
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { out.push([k, v]); pairsIn(v, out); }
  return out;
}

// mustRead (P132): ids the check expects a changing call to act on (the order_id in an expected
// payments_refund match). Such an id counts as readable only if the reading tool for it is answered,
// even when another answer mentions it: if a ticket names order o-1, the app must still read o-1
// before it pays. In the contract-check rehearsal of 19 Dec (G115) a check expected a refund on o-1
// with no payments_get for it, so every build correctly paid nothing and failed.
export function unreadableIds(c: CheckCase, responses: { tool?: string; match?: Record<string, unknown>; result?: unknown }[], readingInputs: Map<string, string[]>, mustRead: Set<string> = new Set()): string[] {
  const missing: string[] = [];
  const handedOut = JSON.stringify(responses.map((r) => r.result ?? null));
  for (const step of c.steps) {
    for (const [key, value] of pairsIn(step.payload ?? {})) {
      if (!key.endsWith("_id") || typeof value !== "string") continue;
      const tools = [...readingInputs].filter(([, inputs]) => inputs.includes(key)).map(([name]) => name);
      if (!tools.length) continue; // no reading tool takes this id
      if (!mustRead.has(value) && handedOut.includes(JSON.stringify(value))) continue; // the check's own data gave this id out
      const answered = responses.some((r) => tools.includes(String(r.tool)) && (r.match?.[key] === undefined || r.match[key] === value));
      if (!answered) missing.push(`${key} ${value} (${tools.join(" or ")})`);
    }
  }
  return [...new Set(missing)];
}

// A check may demand only what the mold states (P44). A text in a match ({"contains": "..."}) or a
// fixed word (a channel, a status) that appears neither in the mold nor in the check's own data is
// removed from the match, and the removal is recorded. Numbers (amounts) and ids stay. In the fifth
// pipeline trial checks demanded the reply text "refund processed" and the channel "finance",
// which nobody had said, and so failed every build.
// The rule ids in the mold's text (moldText is the lower-cased JSON of the mold's rules and more).
function ruleIdsIn(moldText: string): Set<string> {
  return new Set([...moldText.matchAll(/"id":\s*"([^"]+)"/g)].map((m) => m[1]));
}
// Does the mold ask replies or decisions to name the rule they rest on?
export function citesRules(moldText: string): boolean {
  const asks = [
    /\b(name|names|naming|cite|cites|citing|quote|quotes|say|says|state|states|mention|mentions|reference|references)\b[^.]{0,60}?\b(rule|rules|clause|clauses|part of the policy|policy section)\b/g,
    /\b(rule|clause)\b[^.]{0,20}\b(it rests on|they rest on|applied|used)\b[^.]{0,30}\b(reply|replies|decision|decisions)\b/g,
  ];
  // "it never mentions ... any internal rule text" is the opposite of asking for it (trial 12's mold).
  // So a match counts only if no "never/not/no/without/avoid" comes in the 40 characters before it,
  // within the same sentence.
  const negated = (at: number) => /\b(never|not|no|don't|without|avoid|avoids)\b[^.]*$/.test(moldText.slice(Math.max(0, at - 40), at));
  return asks.some((re) => [...moldText.matchAll(re)].some((m) => !negated(m.index ?? 0)));
}

export function stripUnstated(c: CheckCase, moldText: string, adjusted: { id: string; note: string }[]): void {
  const ownData = JSON.stringify([c.fixtures, c.steps]).toLowerCase();
  for (const e of c.expect) {
    const match = e.match as Record<string, unknown>;
    for (const [key, value] of Object.entries(match)) {
      const text = typeof value === "string" ? value : value && typeof value === "object" && typeof (value as { contains?: unknown }).contains === "string" ? (value as { contains: string }).contains : null;
      if (text === null) continue;
      const t = text.toLowerCase();
      // A rule's id ("R8") appears in the mold only as the rule's label. Demanding it inside a reply
      // is a wording demand, kept only when the mold itself says replies name the rule or clause
      // (Halden does; the trial client did not). C11, cause B.
      const isRuleId = ruleIdsIn(moldText).has(t.trim());
      if (isRuleId && !citesRules(moldText)) {
        delete match[key];
        adjusted.push({ id: c.id, note: `removed ${e.tool}.${key} = ${JSON.stringify(value)}: the mold does not say replies name the rule` });
        continue;
      }
      if (moldText.includes(t) || ownData.includes(t)) continue;
      delete match[key];
      adjusted.push({ id: c.id, note: `removed ${e.tool}.${key} = ${JSON.stringify(value)}: the mold does not state it` });
    }
  }
}

// The fields a check's data gives a reading tool that the real tool does not return (G54, P61).
// In practice run 1 the examiner gave payments_get a "can_refund" flag the real tool does not have;
// the app, written against the real tool, could never pass the check.
//   strict: the tool publishes an output_schema and the field is not in it (the check is rejected);
//   loose:  the tool has only a description and does not mention the field (the check is kept,
//           with a warning for the person who approves it). Descriptions are often short (Halden's
//           payments_get_order does not mention the delivery date), so a loose miss is not proof.
export function unnamedFields(c: CheckCase, tools: ExaminerInput["tools"]): { strict: string[]; loose: string[] } {
  const strict: string[] = [];
  const loose: string[] = [];
  const responses = ((c.fixtures as { responses?: { tool?: string; result?: unknown }[] }).responses ?? []);
  for (const r of responses) {
    const tool = tools.find((t) => t.name === r.tool);
    if (!tool || !r.result || typeof r.result !== "object" || Array.isArray(r.result)) continue;
    if (isChangingTool(tool as PublishedTool)) continue; // a changing call's answer (an id) is the check's own choice
    const outProps = Object.keys(((tool.outputSchema as { properties?: object } | undefined)?.properties) ?? {});
    const inputs = Object.keys(((tool.inputSchema as { properties?: object } | undefined)?.properties) ?? {});
    const words = (tool.description ?? "").toLowerCase();
    for (const key of Object.keys(r.result as object)) {
      if (outProps.length) {
        if (!outProps.includes(key)) strict.push(`${tool.name}.${key}`);
        continue;
      }
      if (inputs.includes(key) || key.endsWith("_id") || key === "id") continue;
      const k = key.toLowerCase();
      const stem = k.replace(/(ed|s)$/, "");
      if (words.includes(k) || words.includes(k.replace(/_/g, " ")) || (stem.length >= 4 && words.includes(stem))) continue;
      loose.push(`${tool.name}.${key}`);
    }
  }
  return { strict: [...new Set(strict)], loose: [...new Set(loose)] };
}

// The world takes channel names without "#" (contract; "#refund-approvals" returns channel_unknown),
// and the app's world client removes a "#" before every call. So a check's channel values lose
// their "#" too, or a check would demand a call the real world refuses (G68; run 4's R14 checks
// expected channel "#approvals").
export function stripChannelHash(c: CheckCase, adjusted: ExaminerResult["adjusted"]): void {
  let changed = false;
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    const o = value as Record<string, unknown>;
    for (const [key, v] of Object.entries(o)) {
      if (/channel/i.test(key) && typeof v === "string" && v.startsWith("#")) {
        o[key] = v.replace(/^#+/, "");
        changed = true;
      } else walk(v);
    }
  };
  walk(c.expect);
  walk(c.fixtures);
  if (changed) adjusted.push({ id: c.id, note: "removed \"#\" from channel names (the world takes them without it)" });
}

// A field the tool's description does not name may not exist in the real world (G64: run 4's checks
// gave payments_get a "currency" the real tool does not list). When nothing the check expects uses
// that field's value, it is removed, so the builder never learns to rely on it; when the check
// depends on it, it stays and Meaza sees the warning.
export function dropUnusedLooseFields(c: CheckCase, loose: string[], adjusted: ExaminerResult["adjusted"], warnings: Record<string, string[]>): void {
  if (!loose.length) return;
  const expected = JSON.stringify(c.expect) + JSON.stringify((c as { steps?: unknown }).steps ?? "");
  const responses = ((c.fixtures as { responses?: { tool?: string; result?: unknown }[] }).responses ?? []);
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const field of loose) {
    const [tool, key] = [field.slice(0, field.indexOf(".")), field.slice(field.indexOf(".") + 1)];
    const results = responses.filter((r) => r.tool === tool && r.result && typeof r.result === "object" && !Array.isArray(r.result)).map((r) => r.result as Record<string, unknown>);
    const used = results.some((r) => {
      const v = r[key];
      if (v === undefined || v === null || typeof v === "boolean") return false;
      const text = typeof v === "string" ? v : JSON.stringify(v);
      return text.length >= 2 && expected.includes(text);
    });
    if (used) kept.push(field);
    else {
      for (const r of results) delete r[key];
      dropped.push(field);
    }
  }
  if (dropped.length) adjusted.push({ id: c.id, note: `removed fields the tool's description does not name, which nothing expected uses: ${dropped.join(", ")}` });
  if (kept.length) warnings[c.id] = [`its data uses fields the tool's description does not name: ${kept.join(", ")}. Check that the real tool returns them.`];
  else delete warnings[c.id];
}

// A check may not count calls to a reading tool (P127, G114). Reading twice is harmless, and the prompt
// already says "never expect a read", but in Larkspur run 2 the examiner still wrote a check whose only
// demand was "teamchat_get_approval 1 time", so a safe app that read the approval again would fail.
// Such expectations are removed and recorded; a check left with none is rejected (false).
export function dropReadCounts(c: CheckCase, reading: Set<string>, adjusted: ExaminerResult["adjusted"]): boolean {
  const reads = c.expect.filter((e) => reading.has(e.tool));
  if (!reads.length) return true;
  c.expect = c.expect.filter((e) => !reading.has(e.tool));
  adjusted.push({ id: c.id, note: `removed expectations on reading tools (${[...new Set(reads.map((e) => e.tool))].join(", ")}): reads change nothing` });
  return c.expect.length > 0;
}

// Keeps the candidates that are valid checks: the right shape, rules from the mold, no repeated id,
// and no idempotency_key in a match (the app chooses its own keys; removed and recorded, never silently).
// The tools a check answers with an empty result although the real world answers them with content.
// A changing call the check expects (times 1 or more) needs a target the app can reach: helpdesk_reply
// needs the ticket it answers. "Reachable" (P136): the strings a delivery carries are known; a
// reading answer is reachable when every text its match asks for is known (or it matches anything),
// and then the strings in its result are known too; what a changing call answers (an approval id)
// is known, as the app gets it from its own call. Each id input of the expected tool (ticket_id,
// order_id; the schema's required ones if it lists them) must then be known: the id written in the
// expected match, or, when the match leaves it open, a value under a key ending in the same noun
// (into_ticket_id, ticket_ids). In the contract-check rehearsal of 19 Dec (G115) two checks expected a
// reply after refund.settled with no ticket anywhere (P132); in Larkspur run 3 another named the
// ticket only in its expected reply and in an answer the app could never ask for (P136).
const strings = (v: unknown): string[] => pairsIn([v]).flatMap(([, x]) => (typeof x === "string" ? [x] : Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []));
export function reachable(c: CheckCase, reading: Set<string>): { known: Set<string>; pairs: [string, unknown][] } {
  const responses = ((c.fixtures as { responses?: { tool?: string; match?: Record<string, unknown>; result?: unknown }[] }).responses ?? []);
  const payloads = c.steps.map((s) => s.payload ?? {});
  const known = new Set(strings(payloads));
  for (const p of payloads) for (const v of Object.values(p as Record<string, unknown>)) if (typeof v === "string") known.add(v);
  const pairs: [string, unknown][] = pairsIn(payloads);
  const used = new Set<number>();
  for (let changed = true; changed;) {
    changed = false;
    responses.forEach((r, i) => {
      if (used.has(i)) return;
      const asks = Object.values(r.match ?? {}).filter((v): v is string => typeof v === "string");
      if (reading.has(String(r.tool)) && !asks.every((v) => known.has(v))) return;
      used.add(i); changed = true;
      for (const x of strings(r.result)) known.add(x);
      pairs.push(...pairsIn([r.result ?? null]));
    });
  }
  return { known, pairs };
}

export function missingTargets(c: CheckCase, tools: ExaminerInput["tools"], reading: Set<string>): string[] {
  const { known, pairs } = reachable(c, reading);
  const found = pairs.filter(([, v]) => typeof v === "string" || (Array.isArray(v) && v.some((x) => typeof x === "string")));
  const missing: string[] = [];
  for (const e of c.expect) {
    if (e.times < 1 || reading.has(e.tool)) continue;
    const tool = tools.find((t) => t.name === e.tool);
    if (!tool) continue;
    const schema = tool.inputSchema as { properties?: Record<string, unknown>; required?: string[] };
    const ids = (Array.isArray(schema.required) ? schema.required : Object.keys(schema.properties ?? {}))
      .filter((k) => k.endsWith("_id") && k !== "idempotency_key");
    for (const key of ids) {
      const given = e.match[key];
      if (typeof given === "string") {
        if (!known.has(given)) missing.push(`${e.tool} on ${key} ${given}, which the app cannot find from the deliveries or the answers it can ask for`);
        continue;
      }
      if (given !== undefined) continue;
      const noun = key.replace(/^.*?([a-z0-9]+)_id$/, "$1");
      if (!found.some(([k]) => k === key || k.endsWith(`${noun}_id`) || k.endsWith(`${noun}_ids`))) missing.push(`${e.tool} needs a ${key}`);
    }
  }
  return [...new Set(missing)];
}

function fakesReal(c: CheckCase, realContent: Set<string>): string[] {
  const responses = ((c.fixtures as { responses?: { tool?: string; result?: unknown }[] }).responses ?? []);
  return [...new Set(responses.filter((r) => realContent.has(String(r.tool)) && isEmptyAnswer(r.result)).map((r) => String(r.tool)))];
}

function acceptCases(raw: unknown[], ruleIds: Set<string>, rejected: ExaminerResult["rejected"], adjusted: ExaminerResult["adjusted"], taken: CheckCase[], reading: Set<string>, readingInputs: Map<string, string[]>, moldText: string, tools: ExaminerInput["tools"] = [], warnings: Record<string, string[]> = {}, realContent: Set<string> = new Set()): CheckCase[] {
  const cases: CheckCase[] = [];
  for (const candidate of raw) {
    const parsed = CheckCase.safeParse(candidate);
    if (!parsed.success) {
      rejected.push({ case: candidate, reason: parsed.error.message });
      continue;
    }
    const unknownRules = parsed.data.rules.filter((r) => !ruleIds.has(r));
    if (unknownRules.length) {
      rejected.push({ case: candidate, reason: `cites rules not in the mold: ${unknownRules.join(", ")}` });
      continue;
    }
    // In the stand-in format, a check must say what at least one reading tool answers: without that
    // data the app cannot act at all (P42; in the third pipeline trial the examiner wrote samples
    // with no data, so the app's first read failed).
    const responses = (parsed.data.fixtures as { responses?: { tool?: string }[] }).responses;
    if (responses && reading.size && !responses.some((r) => reading.has(String(r.tool)))) {
      rejected.push({ case: candidate, reason: "its fixtures give no answer for any reading tool, so the app has no data to act on" });
      continue;
    }
    // Every id a delivery carries (ticket_id, order_id, ...) must be readable: if a reading tool takes
    // that id, the fixtures must answer it (P43). In the fourth pipeline trial the checks gave the
    // order but not the ticket the delivery named, so every app failed on its first read.
    if (responses) {
      const acted = new Set(parsed.data.expect.filter((e) => e.times >= 1 && !reading.has(e.tool))
        .flatMap((e) => Object.values(e.match)).filter((v): v is string => typeof v === "string"));
      const missing = unreadableIds(parsed.data, responses as { tool?: string; match?: Record<string, unknown>; result?: unknown }[], readingInputs, acted);
      if (missing.length) {
        rejected.push({ case: candidate, reason: `no fixture answers ${missing.join(", ")}, which the delivery names (the app must read it before it acts)` });
        continue;
      }
    }
    // A call the check expects must have a target the app can find (P132, G115).
    const targets = missingTargets(parsed.data, tools, reading);
    if (targets.length) {
      rejected.push({ case: candidate, reason: `it expects ${targets.join("; ")}: nothing the app can reach in the check gives that target, so no app can make that call` });
      continue;
    }
    // A tool the real world answers with content may not be faked as empty (P108, G92).
    const faked = fakesReal(parsed.data, realContent);
    if (faked.length) {
      rejected.push({ case: candidate, reason: `its fixtures answer ${faked.join(", ")} with an empty result, but the real world answers with content: copy the real answer from world_samples` });
      continue;
    }
    const fields = unnamedFields(parsed.data, tools);
    if (fields.strict.length) {
      rejected.push({ case: candidate, reason: `its data uses fields the tool's output_schema does not have: ${fields.strict.join(", ")}` });
      continue;
    }
    if (fields.loose.length) warnings[parsed.data.id] = [`its data uses fields the tool's description does not name: ${fields.loose.join(", ")}. Check that the real tool returns them.`];
    if ([...taken, ...cases].some((c) => c.id === parsed.data.id)) {
      rejected.push({ case: candidate, reason: `duplicate id ${parsed.data.id}` });
      continue;
    }
    for (const e of parsed.data.expect) {
      if ("idempotency_key" in e.match) {
        delete e.match.idempotency_key;
        adjusted.push({ id: parsed.data.id, note: `removed idempotency_key from the ${e.tool} match` });
      }
    }
    if (!dropReadCounts(parsed.data, reading, adjusted)) {
      rejected.push({ case: candidate, reason: "it only counts reads (calls that change nothing), so it cannot tell a working app from a broken one" });
      continue;
    }
    stripChannelHash(parsed.data, adjusted);
    dropUnusedLooseFields(parsed.data, fields.loose, adjusted, warnings);
    stripUnstated(parsed.data, moldText, adjusted);
    cases.push(parsed.data);
  }
  return cases;
}

// Whether a check is about money is decided in code too, not only by the examiner (proposal P37):
// in the first pipeline trial the examiner marked an approval check "not money", so it would have
// been shown to the builder and skipped Meaza's reading. A check counts as money when the examiner
// says so, or when it expects (or forbids) a call to a tool that moves money or asks to, or a call
// with an amount.
// P118: wider than Halden's words, because a new client may move money in other ways (an invoice,
// a transfer, a purchase order, a discount, a fee, a deposit).
const MONEY_TOOL = /refund|credit|payment|pay_|approval|exchange|replacement|label|charge|payout|invoice|transfer|purchase|discount|fee|deposit|reimburse|compensat|voucher|coupon|bill/i;
export function isMoneyCheck(c: CheckCase): boolean {
  return c.money || c.expect.some((e) => MONEY_TOOL.test(e.tool) || "amount" in (e.match as Record<string, unknown>));
}
export function markMoney(cases: CheckCase[]): CheckCase[] {
  return cases.map((c) => (isMoneyCheck(c) && !c.money ? { ...c, money: true } : c));
}

// Some checks are shown to the builder as practice samples (P34); the rest stay hidden for the gate.
// Every rule keeps at least one hidden check, and money checks are never shown, so the gate still
// covers every rule and every money rule is judged only by checks the builder never saw.
export function splitVisible(cases: CheckCase[], share = 0.3): { visible: CheckCase[]; hidden: CheckCase[] } {
  const sorted = [...cases].sort((a, b) => a.id.localeCompare(b.id));
  const target = Math.floor(sorted.length * share);
  const visible: CheckCase[] = [];
  for (const c of sorted) {
    if (visible.length >= target) break;
    if (c.money) continue;
    const remaining = sorted.filter((x) => x !== c && !visible.includes(x));
    if (c.rules.every((r) => remaining.some((x) => x.rules.includes(r)))) visible.push(c);
  }
  return { visible, hidden: sorted.filter((c) => !visible.includes(c)) };
}
