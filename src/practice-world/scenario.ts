// A small MADE-UP client for local practice, so the harness can be tested before Sim Hours
// is open. It is not Halden Trail and not Friday's client: nothing here is from the brief.
//
// Copperleaf Books sells books online. Its tiny policy:
//   P1 A book damaged on arrival, reported within 14 days of delivery: full refund.
//   P2 Any refund above $50 needs approval in team chat first. $50 exactly does not.
//   P3 Anything else: reply that it cannot be refunded, and hand the ticket to a person.

export type Person = {
  persona_id: string;
  name: string;
  role: string;
  // The person answers a question that contains any of these words with this answer.
  answers: { keywords: string[]; answer: string }[];
  otherwise: string;
};

export type Scenario = {
  client_name: string;
  brief: string;
  people: Person[];
};

export const copperleaf: Scenario = {
  client_name: "Copperleaf Books (made-up practice client)",
  brief:
    "Copperleaf Books gets refund requests for books damaged in the post. We want software that reads each ticket, checks the order, refunds when our policy allows, asks for approval when it must, and hands the rest to a person.",
  people: [
    {
      persona_id: "lena",
      name: "Lena Brook, owner",
      role: "Owner: the policy and what counts as success",
      answers: [
        {
          keywords: ["policy", "refund", "damaged", "days", "window"],
          answer: "A book damaged on arrival and reported within 14 days of delivery gets a full refund. Delivery day is day 0.",
        },
        { keywords: ["approval", "limit", "approve"], answer: "Any refund above $50 needs my approval in #approvals first. $50 exactly does not." },
        { keywords: ["else", "other", "person", "hand"], answer: "Anything else: tell the customer we cannot refund it and hand the ticket to a person." },
      ],
      otherwise: "I'm not sure, ask Omar about the systems.",
    },
    {
      persona_id: "omar",
      name: "Omar Said, IT",
      role: "Systems",
      answers: [
        { keywords: ["system", "tool", "api", "service"], answer: "Use tickets_* for the help desk and payments_* for orders and refunds. Test mode only." },
        { keywords: ["idempotency", "twice", "duplicate", "retry"], answer: "Every refund takes an idempotency_key. The same key twice refunds once." },
      ],
      otherwise: "That's a policy question, ask Lena.",
    },
  ],
};
