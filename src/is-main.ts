// "Is this file the one being started (npm run ...), or is it only imported (by a test)?"
// Comparing paths as text broke twice on Windows (challenge C3): C:\ vs file:///C:/, and
// "desktop" typed in the terminal vs the real folder name "Desktop". So both paths are
// resolved to the real file first, and on Windows compared without regard to case.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function isMain(metaUrl: string): boolean {
  if (!process.argv[1]) return false;
  const real = (path: string) => {
    const resolved = realpathSync.native(path);
    return process.platform === "win32" ? resolved.toLowerCase() : resolved;
  };
  try {
    return real(fileURLToPath(metaUrl)) === real(process.argv[1]);
  } catch {
    return false;
  }
}
