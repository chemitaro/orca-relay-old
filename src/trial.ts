import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const count = z.int().nonnegative();
const port = z.int().min(1024).max(65535);
export const schema = z.strictObject({
  mode: z.literal("b"),
  enabled: z.literal(true),
  approvals: z.array(z.literal(true)).length(7),
  approved: z.int().positive(),
  start: z.int().positive(),
  end: z.int().positive(),
  due: z.int().positive(),
  cents: count.max(2000),
  forecast: count,
  launches: count.max(19),
  reads: count,
  confirmed: z.literal(true),
  exclusive: z.literal(true),
  trial: id,
  sha: z.string().regex(/^[a-f0-9]{40}$/),
  owner: id,
  connection: id,
  range: id,
  generation: z.int().positive(),
  scope: id,
  context: id.min(32),
  dotPort: port,
  botPort: port,
  origin: z.url({ protocol: /^https$/ }).refine((v) => new URL(v).origin === v),
  executable: z.string().regex(/^\/(?:[^/\s\0]+\/)*orca$/),
  version: z.literal("1.4.313"),
  forwarder: z.literal("forwarder"),
  bot: z.literal("bot"),
  seal: z.literal("seal"),
});
export type Trial = z.infer<typeof schema>;
export type Files = {
  identity?: (name: string) => string | undefined;
  read: (name: string) => string;
  fresh: () => boolean;
};

import { lstatSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { check } from "./ledger.ts";
import { privateRead } from "./start.ts";

export const databaseFiles = [
  "ledger.sqlite3",
  "ledger.sqlite3-wal",
  "ledger.sqlite3-shm",
  "ledger.sqlite3-journal",
];
export function privateFiles(path: string): Files {
  const root = dirname(resolve(path));
  check(resolve(path) === join(root, "trial.json") && realpathSync(root) === root);
  check((lstatSync(root).mode & 0o7777) === 0o700);
  for (let dir = root; ; dir = dirname(dir)) {
    check(!lstatSync(join(dir, ".git"), { throwIfNoEntry: false }));
    if (dirname(dir) === dir) break;
  }
  return {
    identity(name) {
      const stat = lstatSync(join(root, name), { throwIfNoEntry: false, bigint: true });
      if (!stat) return;
      check(stat.isFile() && stat.nlink === 1n);
      const fileId = [stat.dev, stat.ino, stat.birthtimeNs].join("/");
      return databaseFiles.includes(name)
        ? fileId
        : `${fileId}/${privateRead(join(root, name), true)}`;
    },
    read(name) {
      check(/^[a-z.]+$/.test(name));
      return privateRead(join(root, name), true);
    },
    fresh: () =>
      databaseFiles.every((name) => !lstatSync(join(root, name), { throwIfNoEntry: false })),
  };
}
export function key(value: string) {
  const bytes = Buffer.from(value, "base64");
  check(bytes.length === 32 && bytes.toString("base64") === value);
  return value;
}
export function readTrial(files: Files) {
  const raw = files.read("trial.json");
  const config = schema.parse(JSON.parse(raw));
  const forwarder = key(files.read(config.forwarder)),
    bot = key(files.read(config.bot)),
    seal = key(files.read(config.seal));
  check(new Set([forwarder, bot, seal]).size === 3);
  return { raw, config, forwarder, bot, seal };
}
export function prepare(files: Files, now: number) {
  const trial = readTrial(files);
  const c = trial.config;
  check(files.fresh() && c.dotPort !== c.botPort && c.cents + c.forecast <= 3000);
  check(
    c.approved <= c.start &&
      c.start <= now &&
      now < c.due &&
      c.due < c.end - 600000 &&
      c.end <= c.start + 10800000 &&
      c.end <= c.approved + 14 * 86400000,
  );
  return trial;
}
export function preflight(args: string[], open: (path: string) => Files, now: number) {
  try {
    if (args.length !== 2 || args[0] !== "--preflight" || !args[1]) return 1;
    prepare(open(args[1]), now);
    return 0;
  } catch {
    return 1;
  }
}
