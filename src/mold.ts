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
