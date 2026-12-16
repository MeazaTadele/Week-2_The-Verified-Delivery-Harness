// Runs the relay and starts it again if it stops (P115, G96). In graded Halden attempt 2 the relay
// kept failing to reconnect after a long internet outage although the internet was back; Ctrl+C
// and a fresh start fixed it at once. Under this script the relay exits by itself after 6 failed
// reconnections (exit code 75), and any stop that is not Ctrl+C is followed by a fresh start.
//
// Run: npm run relay:auto        Stop: Ctrl+C (stops both)

import { spawn } from "node:child_process";

let stopping = false;
process.on("SIGINT", () => { stopping = true; }); // the relay gets Ctrl+C too and stops itself
process.on("SIGTERM", () => { stopping = true; });

for (let start = 1; !stopping; start++) {
  const code = await new Promise<number | null>((resolve) => {
    const child = spawn(process.execPath, ["--env-file-if-exists=.env", "src/relay.ts"], { stdio: "inherit", env: { ...process.env, RELAY_SUPERVISED: "1" } });
    child.on("exit", (c) => resolve(c));
  });
  if (stopping || code === 0) break;
  console.error(`relay-forever: the relay stopped (exit code ${code}); starting it again in 5 s (Ctrl+C to stop)`);
  await new Promise((r) => setTimeout(r, 5000));
}
