// A reporter for Node's test runner: prints one JSON line per finished test,
// so the gate can read which attempt of which case passed or failed.

type TestEvent = {
  type: string;
  data: { name: string; nesting: number; details?: { type?: string; error?: { message?: string; cause?: unknown } } };
};

export default async function* jsonLines(source: AsyncIterable<TestEvent>) {
  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    if (event.data.details?.type === "suite") continue;
    const error = event.data.details?.error;
    const message = error ? String((error.cause as { message?: string })?.message ?? error.cause ?? error.message) : undefined;
    yield JSON.stringify({ passed: event.type === "test:pass", name: event.data.name, error: message }) + "\n";
  }
}
