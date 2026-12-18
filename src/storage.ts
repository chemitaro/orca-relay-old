import { createHash } from "node:crypto";
import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { check } from "./ledger.ts";
import { databaseFiles } from "./trial.ts";

export type Verify = (sql: DatabaseSync) => () => void;
type Options = {
  raw?: string;
  exact?: boolean;
  open?: (path: string) => DatabaseSync;
  remove?: (path: string) => void;
};
function identity(s: BigIntStats, exact: boolean) {
  check(s.isFile() && s.nlink === 1n && Number(s.uid) === process.getuid?.());
  check(exact ? (s.mode & 0o7777n) === 0o600n : (s.mode & 0o077n) === 0n);
  return [s.dev, s.ino, s.birthtimeNs, s.size, s.mode].join("/");
}
function scan(path: string, exact: boolean) {
  const initial = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (!initial) return;
  const id = identity(initial, exact);
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    check(identity(fstatSync(fd, { bigint: true }), exact) === id);
    const bytes = readFileSync(fd);
    check(
      BigInt(bytes.length) === initial.size &&
        identity(lstatSync(path, { bigint: true }), exact) === id,
    );
    return { bytes, stamp: id + "/" + createHash("sha256").update(bytes).digest("hex") };
  } finally {
    closeSync(fd);
  }
}
export function openStorage(path: string, verify?: Verify, options: Options = {}) {
  const root = dirname(path);
  check(realpathSync(root) === resolve(root));
  const paths = databaseFiles.map((name) => path + name.slice(databaseFiles[0].length));
  const open = options.open ?? ((name) => new DatabaseSync(name));
  const absent = (name: string) => !lstatSync(name, { throwIfNoEntry: false });
  if (!verify) {
    check(paths.every(absent));
    const fd = openSync(path, "wx", 0o600);
    try {
      check(
        identity(fstatSync(fd, { bigint: true }), true) ===
          identity(lstatSync(path, { bigint: true }), true),
      );
      check(paths.slice(1).every(absent));
    } finally {
      closeSync(fd);
    }
    return open(path);
  }
  inspectStorage(path, verify, options);
  const sql = open(path);
  try {
    verify(sql);
    return sql;
  } catch {
    sql.close();
    throw Error("remaining: ledger");
  }
}
export function inspectStorage(path: string, verify: Verify, options: Options = {}) {
  const root = dirname(path),
    exact = options.exact ?? true;
  check(realpathSync(root) === resolve(root));
  const paths = databaseFiles.map((name) => path + name.slice(databaseFiles[0].length));
  const open = options.open ?? ((name) => new DatabaseSync(name));
  const absent = (name: string) => !lstatSync(name, { throwIfNoEntry: false });
  function capture() {
    const files = paths.map((name) => scan(name, exact));
    check(files[0] && !files[3]);
    if (options.raw !== undefined) {
      const config = scan(join(root, "trial.json"), exact);
      check(config?.bytes.equals(Buffer.from(options.raw)));
      files.push(config);
    }
    return files;
  }
  const before = capture();
  const temp = mkdtempSync(join(root, "inspect-"));
  const copy = join(temp, databaseFiles[0]);
  let recheck: ReturnType<Verify>;
  try {
    check((lstatSync(temp).mode & 0o7777) === 0o700);
    for (const [i, file] of before.slice(0, 2).entries()) {
      if (file) writeFileSync(i ? copy + "-wal" : copy, file.bytes, { flag: "wx", mode: 0o600 });
    }
    const sql = open(copy);
    try {
      recheck = verify(sql);
    } finally {
      sql.close();
    }
  } finally {
    cleanup();
  }
  function cleanup() {
    try {
      for (const name of databaseFiles) {
        const file = join(temp, name);
        if (!absent(file)) (options.remove ?? unlinkSync)(file);
      }
      rmdirSync(temp);
    } catch {
      throw Error("remaining: inspection copy");
    }
  }
  const after = capture();
  check(before.every((file, i) => file?.stamp === after[i]?.stamp));
  recheck();
}
