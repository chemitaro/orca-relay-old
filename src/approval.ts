import { createHash } from "node:crypto";
import {
  closeSync,
  fsyncSync,
  lstatSync,
  openSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { managementFiles, verifyOwner } from "./drain.ts";
import { check, opaque } from "./ledger.ts";
import { idle } from "./resident.ts";
import { privateRead } from "./start.ts";
import { inspectStorage } from "./storage.ts";
import { attachment, uniqueJson } from "./target.ts";
import { databaseFiles, directSchema, type prepareDirect } from "./trial.ts";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const count = z.int().nonnegative(),
  text = z.string().min(1);
const usage = z.strictObject({
  launches: count,
  retries: count,
  cents: count,
  forecast: count,
  last: count,
  reported: count,
  attempts: count,
  attempted: count.nullable(),
});
const permit = z.strictObject({ root: text, config: text, attachment: text });
const replacement = permit.extend({
  previous: text,
  approved: z.literal(true),
  unregistered: z.literal(true),
  unsubscribed: z.literal(true),
  reconciled: z.literal(true),
  extra: count,
  cents: count,
});
const entry = permit.extend({
  directory: text,
  db: text,
  generation: count,
  context: text,
  retentionUntil: count,
  cleanupOwner: text,
  seed: usage,
});
const record = z.strictObject({
  phase: z.enum(["unused", "current", "withdrawing"]),
  removed: z.array(text).optional(),
  history: z.array(entry),
  permit: permit.or(replacement).optional(),
});
type Entry = z.infer<typeof entry>;
function identity(path: string, dir = false) {
  const s = lstatSync(path, { bigint: true });
  check(
    Number(s.uid) === process.geteuid?.() &&
      (dir
        ? s.isDirectory() && (s.mode & 0o7777n) === 0o700n
        : s.isFile() && s.nlink === 1n && (s.mode & 0o7777n) === 0o600n),
  );
  return [s.dev, s.ino, s.birthtimeNs].join("/");
}
function sync(path: string) {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}
function present(path: string) {
  return !!lstatSync(path, { throwIfNoEntry: false });
}
function location(root: string) {
  check(resolve(root) === root && realpathSync(root) === root);
  return identity(root, true);
}
function binding(root: string) {
  return {
    root,
    directory: location(root),
    config: hash(privateRead(join(root, "trial.json"), true)),
    attachment: hash(privateRead(join(root, "attach.json"), true)),
  };
}
function match(e: Entry) {
  const actual = binding(e.root);
  check(
    e.directory === actual.directory &&
      e.config === actual.config &&
      e.attachment === actual.attachment &&
      identity(join(e.root, databaseFiles[0])) === e.db,
  );
}
function stopped(e: Entry, alive: (pid: number) => boolean, transfer: boolean) {
  match(e);
  const path = (name: string) => join(e.root, name);
  const raw = privateRead(path("trial.json"), true);
  const c = directSchema.parse(uniqueJson(raw));
  check(
    c.generation === e.generation &&
      c.context === e.context &&
      c.retentionUntil === e.retentionUntil &&
      c.cleanupOwner === e.cleanupOwner,
  );
  const op = privateRead(path("operation.json"), true);
  z.strictObject({ allowed: z.literal(false), stamp: text }).parse(uniqueJson(op));
  check(!present(path("pending.json")));
  let result: z.infer<typeof usage> | undefined;
  inspectStorage(
    path(databaseFiles[0]),
    (sql) => {
      const owner = verifyOwner(sql, raw, alive, (name) =>
        present(path(name)) ? identity(path(name)) : undefined,
      );
      const r = sql.prepare("SELECT * FROM resident WHERE singleton=1").get();
      check(
        r &&
          r.config === hash(JSON.stringify(c)) &&
          r.stopped === 1 &&
          typeof r.owner === "number" &&
          r.owner >= 0 &&
          (!r.owner || !alive(r.owner)) &&
          (r.child === null || (typeof r.child === "number" && r.child > 0 && !alive(r.child))),
      );
      check(sql.prepare("PRAGMA quick_check").get()?.quick_check === "ok");
      for (const name of ["operation.json", "attach.json"]) {
        const id = identity(path(name)) + "/" + privateRead(path(name), true);
        check(
          sql.prepare("SELECT fingerprint FROM originals WHERE name=?").get(name)?.fingerprint ===
            hash(id),
        );
      }
      if (transfer) {
        for (const table of [
          "jobs",
          "tasks",
          "messages",
          "evidence",
          "sender",
          "answers",
          "positions",
        ]) {
          check(
            sql.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table),
          );
        }
        check(idle(sql, true));
        const u = sql
          .prepare(
            "SELECT launches,retries,cents,forecast,last,reported FROM usage WHERE approval=?",
          )
          .get(c.approval);
        check(u && typeof u.last === "number" && typeof r.last === "number");
        result = usage.parse({
          ...u,
          last: Math.max(u.last, r.last),
          attempts: r.attempts,
          attempted: r.attempted,
        });
        validateTotals(sql, e, result);
      }
      return () => {
        owner();
        match(e);
        check(privateRead(path("operation.json"), true) === op);
      };
    },
    { raw },
  );
  return { c, result };
}
function validateTotals(sql: DatabaseSync, e: Entry, u: z.infer<typeof usage>) {
  const rows = sql.prepare("SELECT kind,at_ms FROM reservations").all();
  check(
    rows.every(
      (r) =>
        ["manual", "post", "run", "retry", "challenge"].includes(String(r.kind)) &&
        typeof r.at_ms === "number" &&
        r.at_ms >= e.seed.last &&
        r.at_ms <= u.last,
    ),
  );
  const charges = sql.prepare("SELECT * FROM charges ORDER BY rowid").all();
  let total = e.seed.launches,
    previous = { cents: e.seed.cents, forecast: e.seed.forecast, reported: e.seed.reported };
  for (const row of charges) {
    const charge = z
      .strictObject({ extra: count, cents: count, forecast: count, reported: count })
      .parse(row);
    check(charge.cents >= previous.cents && charge.reported >= previous.reported);
    total += charge.extra;
    previous = charge;
  }
  check(
    u.cents === previous.cents &&
      u.forecast === previous.forecast &&
      u.reported === previous.reported,
  );
  check(
    u.launches === total + rows.filter((r) => r.kind !== "challenge").length &&
      u.retries === e.seed.retries + rows.filter((r) => r.kind === "retry").length &&
      u.cents >= e.seed.cents &&
      u.reported >= e.seed.reported &&
      u.last >= e.seed.last &&
      u.reported <= u.last &&
      (u.attempted === null ? u.attempts === 0 : u.attempts > 0 && u.attempted <= u.last),
  );
}
export function approvalLock(
  approval: string,
  fixture?: { home: string; sync: (path: string) => void },
) {
  const home = fixture?.home ?? userInfo().homedir;
  const flush = fixture?.sync ?? sync;
  const base = join(home, ".orca-relay"),
    parent = join(base, "approvals"),
    area = join(parent, hash(approval));
  const file = join(area, "record.json"),
    lock = join(area, "lock");
  function stamp() {
    check(realpathSync(home) === home && lstatSync(home).uid === process.geteuid?.());
    const ids = [base, parent, area].map(location);
    if (!fixture)
      for (let p = area; ; p = dirname(p)) {
        check(!present(join(p, ".git")));
        if (p === dirname(p)) break;
      }
    return [...ids, identity(lock)].join(":");
  }
  const fixed = stamp();
  check(readdirSync(area).sort().join(",") === "lock,record.json");
  const mutex = new DatabaseSync(lock);
  try {
    mutex.exec("PRAGMA journal_mode=MEMORY;BEGIN EXCLUSIVE");
    const read = () => {
      check(mutex.isTransaction && stamp() === fixed);
      const id = identity(file),
        raw = privateRead(file, true);
      check(identity(file) === id && stamp() === fixed);
      return { id, raw };
    };
    let original = read();
    const state = record.parse(uniqueJson(original.raw));
    const { history } = state;
    const last = history.at(-1);
    check((state.phase === "unused") === !last);
    const removed = state.removed ?? [];
    check(state.phase === "withdrawing" ? !!state.removed && !state.permit : !state.removed);
    check(removed.every((root) => history.some((h) => h.root === root)));
    check(
      history.every((h, i) => h.generation === i + 1) &&
        new Set(history.map((h) => h.root)).size === history.length &&
        new Set(history.map((h) => h.context)).size === history.length,
    );

    function verify() {
      const fresh = read();
      check(original.id === fresh.id && original.raw === fresh.raw);
    }
    function save(value: unknown) {
      const tmp = join(area, opaque().toLowerCase() + ".tmp");
      const raw = JSON.stringify(value);
      check(Buffer.byteLength(raw) <= 65536);
      verify();
      writeFileSync(tmp, raw, { flag: "wx", mode: 0o600 });
      const id = identity(tmp);
      flush(tmp);
      verify();
      check(identity(tmp) === id);
      renameSync(tmp, file);
      flush(area);
      original = { id, raw };
      verify();
    }
    function begin(
      root: string,
      trial: ReturnType<typeof prepareDirect>,
      alive: (pid: number) => boolean,
      now: number,
    ) {
      verify();
      const c = trial.config,
        p = state.permit,
        b = binding(root);
      check(!present(join(root, "pending.json")));
      check(
        c.approval === approval &&
          p &&
          p.root === root &&
          p.config === b.config &&
          p.config === hash(trial.raw) &&
          p.attachment === b.attachment,
      );
      check(
        !history.some(
          (h) => h.context === c.context || h.root === root || h.directory === b.directory,
        ),
      );
      let seed = {
        launches: c.launches,
        cents: c.cents,
        retries: 0,
        forecast: c.forecast,
        reported: c.start,
        last: now,
        attempts: 0,
        attempted: null,
      } as z.infer<typeof usage>;
      if (last) {
        const grant = replacement.parse(p);
        check(grant.previous === last.db && c.generation === last.generation + 1);
        const { c: old, result } = stopped(last, alive, true);
        check(result && result.last <= now);
        const previous = attachment.parse(
          uniqueJson(privateRead(join(last.root, "attach.json"), true)),
        );
        for (const key of ["bot", "chat", "agent", "workspaceId", "automation"] as const)
          check(previous[key] === trial.mapping[key]);
        for (const key of [
          "approval",
          "owner",
          "range",
          "scope",
          "connection",
          "approved",
          "start",
          "due",
          "cutoff",
          "end",
          "approvalUntil",
          "launchLimit",
          "retryLimit",
          "costLimit",
          "forecastLimit",
          "retentionUntil",
          "cleanupOwner",
        ] as const)
          check(c[key] === old[key]);
        seed = usage.parse({
          ...result,
          last: now,
          launches: result.launches + grant.extra,
          cents: result.cents + grant.cents,
        });
      } else {
        permit.parse(p);
        check(c.generation === 1);
      }
      check(
        now < c.due &&
          seed.launches + c.remainingLaunches < c.launchLimit &&
          seed.retries <= c.retryLimit &&
          seed.cents <= c.costLimit &&
          seed.cents + seed.forecast <= c.forecastLimit &&
          seed.attempts < 3,
      );
      const next = {
        ...b,
        generation: c.generation,
        context: c.context,
        retentionUntil: c.retentionUntil,
        cleanupOwner: c.cleanupOwner,
        seed,
      };
      save({ phase: "preparing", history, permit: p, next });
      return {
        seed,
        commit(db: string) {
          const e = { ...next, db };
          match(e);
          flush(join(root, databaseFiles[0]));
          flush(join(root, "operation.json"));
          flush(root);
          inspectStorage(
            join(root, databaseFiles[0]),
            (sql) => {
              const row = sql
                .prepare(
                  "SELECT launches,retries,cents,forecast,usage.last,reported,attempts,attempted FROM usage,resident WHERE approval=? AND stopped=0 AND config=?",
                )
                .get(approval, hash(JSON.stringify(c)));
              check(row && Object.entries(seed).every(([k, v]) => row[k] === v));
              const op = privateRead(join(root, "operation.json"), true);
              check(
                JSON.parse(op).allowed === true &&
                  sql.prepare("SELECT fingerprint FROM originals WHERE name='operation.json'").get()
                    ?.fingerprint === hash(identity(join(root, "operation.json")) + "/" + op),
              );
              return () => match(e);
            },
            { raw: trial.raw },
          );
          if (last) {
            const prior = stopped(last, alive, true).result;
            const grant = replacement.parse(p);
            check(
              prior &&
                prior.launches + grant.extra === seed.launches &&
                prior.cents + grant.cents === seed.cents &&
                prior.last <= seed.last &&
                prior.retries === seed.retries &&
                prior.forecast === seed.forecast &&
                prior.attempts === seed.attempts &&
                prior.attempted === seed.attempted &&
                prior.reported === seed.reported,
            );
          }
          match(e);
          save({ phase: "current", history: [...history, e] });
        },
      };
    }
    function current(root: string, sql: DatabaseSync) {
      verify();
      check(state.phase === "current" && last && last.root === root && !state.permit);
      match(last);
      const row = sql
        .prepare(
          "SELECT launches,retries,cents,forecast,max(usage.last,resident.last) AS last,reported,attempts,attempted FROM usage,resident WHERE approval=?",
        )
        .get(approval);
      validateTotals(sql, last, usage.parse(row));
    }
    function inspect(root: string) {
      verify();
      const e = history.find((h) => h.root === root);
      check(e && !removed.includes(root));
      match(e);
    }
    function withdraw(
      root: string,
      alive: (pid: number) => boolean,
      now: number,
      remove: () => void,
    ) {
      inspect(root);
      check(!state.permit);
      function empty(e: Entry) {
        check(location(e.root) === e.directory);
        for (const name of [
          ...databaseFiles,
          ...managementFiles,
          "attach.json",
          "receiver",
          "bot",
          "forwarder",
          "seal",
          "pending.json",
        ])
          check(!present(join(e.root, name)));
      }
      for (const h of history) {
        if (removed.includes(h.root)) {
          empty(h);
          continue;
        }
        const { c } = stopped(h, alive, false);
        check(c.approval === approval && now >= c.end && now >= h.retentionUntil);
      }
      check(readdirSync(area).sort().join(",") === "lock,record.json");
      const closing = { phase: "withdrawing", history, removed };
      save(closing);
      inspect(root);
      remove();
      removed.push(root);
      for (const h of history) if (removed.includes(h.root)) empty(h);
      save(closing);
      if (history.every((h) => removed.includes(h.root))) {
        verify();
        check(readdirSync(area).sort().join(",") === "lock,record.json");
        unlinkSync(file);
        check(stamp() === fixed);
        unlinkSync(lock);
        rmdirSync(area);
        flush(parent);
      }
    }
    return { begin, current, verify, inspect, withdraw, close: () => mutex.close() };
  } catch (error) {
    mutex.close();
    throw error;
  }
}
