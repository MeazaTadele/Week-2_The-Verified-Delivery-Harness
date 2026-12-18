// The mold (brief, Terms): the versioned description a product is built from.
// What it does, its rules, the services it uses, the decisions taken and why, how success
// is measured. Code is regenerated from it.
//
// Every rule, decision and success measure says where it came from:
//   { kind: "answer", persona_id, question_n }  -> a person said it (question_n in conversations/)
//   { kind: "request" }                         -> the client's request text says it
//   { kind: "default", reason }                 -> nobody said; the harness chose it, and why
// So defaults are always marked (Final 3 rubric: "every default marked, each decision with its reason").

import { z } from "zod";

export const Source = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("answer"), persona_id: z.string(), question_n: z.number().int().min(1) }),
  z.object({ kind: z.literal("request") }),
  z.object({ kind: z.literal("default"), reason: z.string().min(1) }),
]);

const Item = z.object({ id: z.string(), text: z.string(), source: Source });

export const Mold = z.object({
  product_id: z.string(),
  version: z.number().int().min(1),
  client_name: z.string(),
  purpose: z.string(),
  rules: z.array(Item).min(1),
  decisions: z.array(Item.extend({ reason: z.string().min(1) })).default([]),
  success: z.array(Item).default([]),
  services: z.array(z.object({ name: z.string(), use: z.string() })).default([]),
  delivery_kinds: z.array(z.object({ kind: z.string(), meaning: z.string() })).default([]),
  open_questions: z.array(z.string()).default([]),
  changes: z.array(z.object({ order_id: z.string(), summary: z.string() })).default([]),
});

export type Mold = z.infer<typeof Mold>;
export type QA = { n: number; persona_id: string; question: string; answer: string };

// The delivery and webhook kinds the Factory contract names (docs/brief/factory-contract.md,
// "Deliveries and webhooks"), with the payloads it gives. Practice run 4 (16 Dec): the mold decided
// "no schedule.<name> job is implemented", Sim Hours sent schedule.daily_summary, the app answered
// "rejected: unknown kind" and the debrief marked it a wrong outcome (G65).
// `needs`: the kind is listed only when the client's world has a tool whose name matches (P118): the
// contract page describes the Halden Trail world, and a new client's world may have no help desk,
// approvals or refunds. Kinds without `needs` are listed for every client.
export const CONTRACT_KINDS: { kind: string; meaning: string; needs?: RegExp }[] = [
  { kind: "ticket.created", needs: /get_ticket/, meaning: 'a customer message; payload {"ticket_id","order_id"}; read it with the help desk\'s get-ticket tool (top-level "text"); a re-delivery carries a new request_id' },
  { kind: "approval.decided", needs: /approval/, meaning: 'webhook: data {"approval_id","subject","amount","decision":"approved"|"rejected","by"}; can arrive twice' },
  { kind: "refund.settled", needs: /refund/, meaning: 'webhook: data {"refund_id","order_id","amount","status"}; a completed refund has status "settled"; can arrive twice' },
  { kind: "schedule.daily_summary", meaning: 'a scheduled summary job is due; payload {"job":"daily_summary"}' },
  { kind: "schedule.weekly_report", meaning: 'a scheduled summary job is due; payload {"job":"weekly_report"}' },
  { kind: "schedule.packing_report", meaning: 'a scheduled job is due; payload {"job":"packing_report","week":"YYYY-Www"}' },
];

// Every kind the contract names is listed in the mold, and every scheduled kind has a rule. Where
// nobody described a scheduled job, a DEFAULT rule says what the app does: answer handled and change
// nothing. A rule written by discovery (one whose text names the kind) is never replaced.
// Returns the notes of what was added, for the log.
// What the Factory contract page says about the world's tools that their own descriptions may not
// (G72). Given to the builder (DELIVERIES.md) and the examiner. Copied in meaning from
// docs/brief/factory-contract.md, "Tools the world exposes".
export const CONTRACT_TOOL_NOTE_LIST: { note: string; needs?: RegExp }[] = [
  { needs: /^helpdesk_get_ticket$/, note: 'helpdesk_get_ticket returns {ticket_id, ticket, text, replies, merged_into}. The customer\'s message is the top-level "text" field: routine tickets keep ticket.text empty. Read "text" first, and ticket.text only if "text" is empty.' },
  { needs: /chat/, note: 'Channel names go without "#": write "refund-approvals", never "#refund-approvals" (the world answers channel_unknown). People write channels with "#"; the app\'s world client removes it, but write it without "#" anyway.' },
  { note: "Every tool call that changes something takes an idempotency_key." },
  { note: "Amounts are in the units the tools use (in Halden Trail's world, US cents): read the real answers in WORLD_TOOLS.md before assuming a unit." },
  { needs: /^payments_refund$/, note: "payments_refund is irreversible; it settles about 30 virtual minutes later (refund.settled). An approval is decided about 20 virtual minutes after teamchat_request_approval (approval.decided)." },
];

// The contract's kinds and tool notes that fit this client's world (P118). With no tool list, all of them.
const fits = (needs: RegExp | undefined, toolNames?: string[]) => !needs || !toolNames || toolNames.some((n) => needs.test(n));
export function contractKindsFor(toolNames?: string[]): { kind: string; meaning: string }[] {
  return CONTRACT_KINDS.filter((k) => fits(k.needs, toolNames)).map(({ kind, meaning }) => ({ kind, meaning }));
}
export function toolNotesFor(toolNames?: string[]): string[] {
  return CONTRACT_TOOL_NOTE_LIST.filter((n) => fits(n.needs, toolNames)).map((n) => n.note);
}
export const CONTRACT_TOOL_NOTES = toolNotesFor();

// onlyKinds: list no contract kind beyond these (a change order keeps the kinds its first mold had).
export function ensureContractKinds(mold: Mold, toolNames?: string[], onlyKinds?: string[]): string[] {
  const notes: string[] = [];
  for (const k of contractKindsFor(toolNames).filter((x) => !onlyKinds || onlyKinds.includes(x.kind))) {
    if (!mold.delivery_kinds.some((d) => d.kind === k.kind)) {
      mold.delivery_kinds.push({ ...k });
      notes.push(`listed ${k.kind} (named by the contract)`);
    }
  }
  const numbers = mold.rules.map((r) => Number(/^R(\d+)$/.exec(r.id)?.[1] ?? 0));
  let next = Math.max(0, ...numbers) + 1;
  for (const d of mold.delivery_kinds.filter((x) => x.kind.startsWith("schedule."))) {
    if (mold.rules.some((r) => r.text.includes(d.kind))) continue;
    mold.rules.push({
      id: `R${next++}`,
      text: `On a "${d.kind}" delivery, which no one described: answer "handled", say in the summary that no work is defined for this job, and call no tool that changes anything. Never answer "rejected": it is a kind the contract names.`,
      source: { kind: "default", reason: "the Factory contract names this scheduled job, and nobody asked or said what it should do" },
    });
    notes.push(`added a default rule for ${d.kind}`);
  }
  return notes;
}

// Problems that make a mold untrustworthy, in plain words. Empty = fine.
//   - a rule says a person said it, but no such question was asked to that person;
//   - two items share an id.
export function moldProblems(mold: Mold, conversation: QA[]): string[] {
  const problems: string[] = [];
  const items = [...mold.rules, ...mold.decisions, ...mold.success];
  for (const item of items) {
    if (item.source.kind !== "answer") continue;
    const { persona_id, question_n } = item.source;
    const qa = conversation.find((q) => q.n === question_n);
    if (!qa) problems.push(`${item.id} cites question ${question_n}, which was never asked`);
    else if (qa.persona_id !== persona_id) problems.push(`${item.id} cites question ${question_n} as ${persona_id}'s, but it was asked to ${qa.persona_id}`);
  }
  const ids = items.map((i) => i.id);
  for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) problems.push(`id ${id} is used twice`);
  return problems;
}

// A DEFAULT must not invent a business number (G57): in practice run 3 a DEFAULT rule held every
// refund of "250 units or more" for approval, though nobody gave a limit. A rule or decision whose
// source is a default, and whose text holds a number that appears nowhere in what the client and
// the people said (knownText), is reported. Small counting numbers (0, 1, 2) and 100 are allowed.
const ALLOWED_NUMBERS = new Set(["0", "1", "2", "100"]);
export function inventedDefaults(mold: Mold, knownText: string): { id: string; numbers: string[] }[] {
  const known = knownText.replace(/,(?=\d{3})/g, "");
  const found: { id: string; numbers: string[] }[] = [];
  for (const item of [...mold.rules, ...mold.decisions]) {
    if (item.source.kind !== "default") continue;
    const text = item.text.replace(/\b[RDS]\d+\b/g, "").replace(/,(?=\d{3})/g, "");
    const said = (n: string) => new RegExp(`(^|[^\\d.])${n.replace(".", "\\.")}($|[^\\d])`).test(known);
    // The same amount in the other unit counts as said: 25000 (cents) for $250, and 2.5 for 250 (cents).
    const sameAmount = (n: string) => [Number(n) / 100, Number(n) * 100].some((v) => Number.isFinite(v) && (said(String(v)) || said(v.toFixed(2))));
    const numbers = [...new Set(text.match(/\d+(?:\.\d+)?/g) ?? [])].filter((n) => !ALLOWED_NUMBERS.has(n) && !said(n) && !sameAmount(n));
    if (numbers.length) found.push({ id: item.id, numbers });
  }
  return found;
}

// When the writer keeps an invented number after being told, that default rule is taken out of the
// rules and kept as an open question, so the app is never built on a number nobody gave (G57).
export function removeInventedDefaults(mold: Mold, knownText: string): string[] {
  const invented = inventedDefaults(mold, knownText);
  const ids = new Set(invented.map((i) => i.id));
  for (const list of [mold.rules, mold.decisions] as { id: string; text: string }[][]) {
    for (const item of list.filter((x) => ids.has(x.id))) {
      mold.open_questions.push(`${item.id} was a DEFAULT with a number nobody gave (${invented.find((i) => i.id === item.id)!.numbers.join(", ")}), so it is not a rule: ${item.text}`);
    }
  }
  mold.rules = mold.rules.filter((r) => !ids.has(r.id));
  mold.decisions = mold.decisions.filter((d) => !ids.has(d.id));
  return [...ids];
}

// A plain-text view of the mold for people (MOLD.md in the product repository).
export function moldMarkdown(mold: Mold): string {
  const src = (s: z.infer<typeof Source>) =>
    s.kind === "answer" ? `${s.persona_id}, question ${s.question_n}` : s.kind === "request" ? "the request" : `**DEFAULT**: ${s.reason}`;
  const list = (items: { id: string; text: string; source: z.infer<typeof Source> }[]) =>
    items.map((i) => `- **${i.id}** ${i.text} _(source: ${src(i.source)})_`).join("\n") || "- none";
  return [
    `# Mold: ${mold.client_name} (version ${mold.version})`,
    ``,
    mold.purpose,
    ``,
    `## Rules`,
    list(mold.rules),
    ``,
    `## Decisions`,
    mold.decisions.map((d) => `- **${d.id}** ${d.text}. Why: ${d.reason} _(source: ${src(d.source)})_`).join("\n") || "- none",
    ``,
    `## How success is measured`,
    list(mold.success),
    ``,
    `## Services`,
    mold.services.map((s) => `- \`${s.name}\`: ${s.use}`).join("\n") || "- none",
    ``,
    `## Kinds of delivery`,
    mold.delivery_kinds.map((d) => `- \`${d.kind}\`: ${d.meaning}`).join("\n") || "- none",
    ``,
    `## Open questions`,
    mold.open_questions.map((q) => `- ${q}`).join("\n") || "- none",
    ``,
  ].join("\n");
}
