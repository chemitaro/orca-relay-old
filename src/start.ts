export function boot(args: string[], open: (path: string) => void) {
  if (args.length !== 2 || args[0] !== "--enable" || !args[1]) return false;
  open(args[1]);
  return true;
}

import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readFileSync,
  realpathSync,
  type Stats,
  statSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";

function owned(s: Stats) {
  if (s.uid !== process.getuid?.() || (s.mode & 0o077) !== 0) throw Error("unsafe");
}
export function privateRead(path: string, exact = false) {
  const dir = dirname(resolve(path));
  if (realpathSync(dir) !== dir) throw Error("unsafe");
  owned(statSync(dir));
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const s = fstatSync(fd);
    owned(s);
    if (exact && ((s.mode & 0o7777) !== 0o600 || (statSync(dir).mode & 0o7777) !== 0o700))
      throw Error("unsafe");
    if (!s.isFile() || s.nlink !== 1 || s.size > 131072) throw Error("unsafe");
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
}
export const ref = z.string().min(1).max(256);
export const approval = z.strictObject({
  approved: z.literal(true),
  registration: ref,
  version: ref,
  destination: ref,
  secretRef: ref,
  until: z.int().positive(),
  max: z.int().positive(),
});
export function permit(read: () => unknown, now: () => number) {
  const initial = approval.safeParse(read()).data;
  if (!initial || initial.until <= now()) return null;
  let stopped = false;
  return {
    run<T>(count: number, action: () => T) {
      if (
        stopped ||
        count >= initial.max ||
        JSON.stringify(approval.safeParse(read()).data) !== JSON.stringify(initial) ||
        now() >= initial.until
      )
        return;
      return action();
    },
    stop() {
      stopped = true;
    },
  };
}
