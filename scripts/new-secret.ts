// Makes a random secret in the same shape as Sim Hours' registration secret (whsec_<base64>).
// For local tests only. In a real run, use the secret Sim Hours shows when you register.

import { randomBytes } from "node:crypto";

console.log(`whsec_${randomBytes(24).toString("base64")}`);
