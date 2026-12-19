import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { approvalLock } from "./approval.ts";
import { ensureDisplays } from "./display.ts";
import { check, type Ledger, opaque } from "./ledger.ts";
import type { Config } from "./limits.ts";
import { ensureNotices } from "./monitor.ts";
import type { Probe, RecordEvent } from "./observe.ts";
import { registration } from "./p0.ts";
import { ensureTransitions, unavailable } from "./receipt.ts";
import { ensureReferences } from "./references.ts";
import { ensurePermissions } from "./sender.ts";
import { ensureEvents, ensureSubscriptions, openSubscription } from "./webhook.ts";

export class OwnershipFailure extends Error {}

export class ResidentExit extends Error {
  result: "temporary" | "idle_closed" | "stopped" | "denied";
  constructor(result: ResidentExit["result"]) {
    super(result);
    this.result = result;
  }
}
export class RetryAfter extends Error {
  delay: number;
  constructor(delay: number) {
    super("early");
    this.delay = delay;
  }
}
type Control = {
  approval?: ReturnType<typeof approvalLock>;
  resources?: (name: string) => string | undefined;
  allowed: () => boolean;
  disable: () => void;
};
type Alive = (pid: number) => boolean;
const fingerprint = (c: Config) => createHash("sha256").update(JSON.stringify(c)).digest("hex");
const format = "renewal-v1";
function management(sql: DatabaseSync, legacy = false) {
  const marker =
    sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='originals'").get() &&
    sql.prepare("SELECT fingerprint FROM originals WHERE name='attach-format'").get();
  const current = sql
    .prepare("SELECT 1 FROM pragma_table_info('resident') WHERE name='format'")
    .get();
  if (
    legacy &&
    !marker &&
    !current &&
    !sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='management'").get()
  )
    return;
  const expected =
    legacy && current && sql.prepare("SELECT 1 FROM resident WHERE format='attach-v1'").get()
      ? "attach-v1"
      : format;
  check(current && sql.prepare("SELECT 1 FROM resident WHERE format=?").get(expected));
  if (expected === format)
    check(
      sql
        .prepare(
          "SELECT 1 FROM pragma_table_info('transitions') WHERE name='utc' AND type='INTEGER'",
        )
        .get(),
    );
  if (sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='originals'").get())
    check(marker?.fingerprint === hash(expected));
  const row = sql.prepare("SELECT * FROM management WHERE singleton=1").get();
  check(
    row &&
      ((row.digest === null && row.result === null) ||
        (typeof row.digest === "string" &&
          /^[0-9a-f]{64}$/.test(row.digest) &&
          ["pending", "succeeded", "denied", "idle_closed", "stopped"].includes(
            String(row.result),
          ))),
  );
  check(
    row.running === null
      ? row.result !== "pending"
      : typeof row.running === "string" && row.running.length > 0,
  );
  return row;
}
export function idle(sql: DatabaseSync, transfer = false) {
  if (transfer) check(management(sql, true)?.running == null);
  const any = (table: string, condition: string) =>
    sql.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table) &&
    sql.prepare(`SELECT 1 FROM ${table} WHERE ${condition} LIMIT 1`).get();
  return (
    !any("tasks", "state IS NOT 'completed'") &&
    !any("jobs", "state IS NOT 'accepted'") &&
    !any("displays", "shown IS NULL") &&
    !any("subscriptions", transfer ? "state IS NOT 'off'" : "state!='active'") &&
    (!transfer ||
      (!any("permissions", "used IS NOT 1") &&
        !any("sender", "NOT EXISTS(SELECT 1 FROM messages WHERE messages.key=sender.key)"))) &&
    !any("effects", "admission IS NULL") &&
    !any(
      "messages",
      "json_extract(data,'$.from')='dot' AND NOT EXISTS(SELECT 1 FROM evidence WHERE evidence.id=messages.id AND kind='display')",
    )
  );
}
export function verifyHistory(sql: DatabaseSync, c: Config, seal?: string) {
  for (const name of [
    "tasks",
    "jobs",
    "messages",
    "positions",
    "answers",
    "sender",
    "evidence",
    "subscriptions",
    "events",
    "attempts",
    "inbox",
    "scans",
    "refs",
    "modes",
    "effects",
    "displays",
    "permissions",
    "notices",
    "transitions",
    "warnings",
    "reservations",
    "charges",
  ]) {
    check(sql.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name));
  }
  const rows = sql.prepare("SELECT * FROM subscriptions LIMIT 2").all();
  const challenged = sql.prepare("SELECT 1 FROM reservations WHERE kind='challenge'").get();
  check(rows.length <= 1);
  if (!rows.length) {
    check(
      !challenged &&
        !sql.prepare("SELECT 1 FROM events UNION ALL SELECT 1 FROM messages LIMIT 1").get(),
    );
  } else {
    const row = rows[0];
    check(
      ["active", "checking", "off"].includes(String(row.state)) &&
        typeof row.revision === "number" &&
        Number.isSafeInteger(row.revision) &&
        row.revision >= 1 &&
        typeof row.until === "number" &&
        Number.isSafeInteger(row.until) &&
        row.until > c.preparation &&
        row.until <= c.end &&
        typeof row.id === "string" &&
        /^[0-9a-f]{64}$/.test(row.id) &&
        typeof row.life === "string" &&
        /^[A-Za-z0-9_-]{32}$/.test(row.life) &&
        row.binding === JSON.stringify(registration(c)),
    );
    if (row.state === "active") {
      check(challenged && typeof row.box === "string" && row.box);
      if (seal)
        openSubscription(
          {
            id: row.id,
            revision: row.revision,
            box: row.box,
            life: row.life,
            until: row.until,
            binding: row.binding,
          },
          Buffer.from(seal, "base64"),
          true,
        );
    } else check(row.box === "");
  }
}
export function verifyResident(
  sql: DatabaseSync,
  c: Config,
  control: Control,
  now: number,
  alive: Alive,
  seal?: string,
) {
  verifyHistory(sql, c, seal);
  check(management(sql)?.running === null);
  check(!sql.prepare("SELECT 1 FROM subscriptions WHERE until<=?").get(now));
  const row = sql.prepare("SELECT * FROM resident WHERE singleton=1").get();
  const usage = sql.prepare("SELECT * FROM usage WHERE approval=?").get(c.approval);
  check(
    control.allowed() &&
      row &&
      row.config === fingerprint(c) &&
      row.stopped === 0 &&
      typeof row.epoch === "number" &&
      typeof row.owner === "number" &&
      (!row.owner || !alive(row.owner)) &&
      (row.child === null || (typeof row.child === "number" && row.child > 0 && !alive(row.child))),
  );
  check(
    usage &&
      now >= Number(usage.last) &&
      now >= Number(row.last) &&
      now < c.due &&
      Number(usage.launches) < c.launchLimit &&
      Number(usage.cents) <= c.costLimit &&
      Number(usage.cents) + Number(usage.forecast) <= c.forecastLimit,
  );
  check(sql.prepare("PRAGMA quick_check").get()?.quick_check === "ok" && idle(sql));
  check(
    Number(usage.launches) >=
      c.launches +
        Number(sql.prepare("SELECT count(*) n FROM reservations WHERE kind!='challenge'").get()?.n),
  );
  return row;
}
function isolateStopped(sql: DatabaseSync) {
  sql.exec(
    "UPDATE jobs SET state='held',reason='stopped' WHERE state IN ('queued','sending');UPDATE subscriptions SET state='off',box='',revision=revision+1 WHERE state!='off'",
  );
}
export function residentState(db: Ledger, c: Config, control: Control, init = false) {
  const { sql } = db;
  check(c.profile === "daily" && db.profile === "daily");
  if (init)
    db.tx(() => {
      for (const setup of [
        ensureSubscriptions,
        ensureEvents,
        ensureDisplays,
        ensureReferences,
        ensurePermissions,
        ensureNotices,
        ensureTransitions,
      ])
        setup(db);
      sql.exec(
        "CREATE TABLE management(singleton INTEGER PRIMARY KEY CHECK(singleton=1),running TEXT,digest TEXT,result TEXT); INSERT INTO management VALUES(1,NULL,NULL,NULL)",
      );
      if (sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='originals'").get())
        sql.prepare("INSERT INTO originals VALUES('attach-format',?)").run(hash(format));
      sql.exec(
        "CREATE TABLE observations(seq INTEGER PRIMARY KEY,data TEXT NOT NULL CHECK(length(CAST(data AS BLOB))<=512));CREATE TABLE resident(singleton INTEGER PRIMARY KEY CHECK(singleton=1),config TEXT,epoch INTEGER,owner INTEGER,child INTEGER,stopped INTEGER,attempts INTEGER,attempted INTEGER,last INTEGER,format TEXT NOT NULL)",
      );
      sql
        .prepare("INSERT INTO resident VALUES(1,?,0,0,NULL,0,0,NULL,?,?)")
        .run(fingerprint(c), db.now(), format);
    });
  let epoch = -1;
  let ownedChild: number | null = null;
  function acquire(alive: Alive, bind = () => {}) {
    db.tx(() => {
      const row = verifyResident(sql, c, control, db.now(), alive);
      bind();
      ownedChild = null;
      epoch = Number(row.epoch) + 1;
      check(
        sql
          .prepare(
            "UPDATE resident SET epoch=?,owner=?,child=NULL,last=? WHERE epoch=? AND stopped=0",
          )
          .run(epoch, process.pid, db.now(), row.epoch).changes === 1,
      );
      if (sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='owner'").get())
        sql.prepare("UPDATE owner SET pid=?").run(process.pid);
      if (sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='permissions'").get())
        sql.exec("DELETE FROM permissions WHERE used=0");
    });
  }
  let draining = false;
  function owner(stopped: boolean, until = c.due) {
    const row = sql
      .prepare("SELECT * FROM resident WHERE epoch=? AND owner=? AND stopped=?")
      .get(epoch, process.pid, Number(stopped));
    if (!row || row.child !== ownedChild || control.allowed() !== !stopped)
      throw new OwnershipFailure("denied");
    check(db.now() >= Number(row.last) && db.now() < until);
    return row;
  }
  const own = () => owner(false);
  function monitorOwner() {
    if (draining && control.resources) verifyOriginal(sql, control.resources, "operation.json");
    return owner(draining, c.end);
  }
  function stop(drain = false, evidence?: () => void) {
    try {
      if (control.resources) verifyOriginal(sql, control.resources, "operation.json");
      control.disable();
      db.tx(() => {
        if (control.resources) {
          const id = control.resources("operation.json");
          check(id);
          check(
            sql
              .prepare("UPDATE originals SET fingerprint=? WHERE name='operation.json'")
              .run(hash(id)).changes === 1,
          );
        }
        check(sql.prepare("UPDATE resident SET stopped=1 WHERE epoch=?").run(epoch).changes === 1);
        isolateStopped(sql);
        if (evidence) {
          sql.exec("SAVEPOINT evidence");
          try {
            evidence();
          } catch {
            sql.exec("ROLLBACK TO evidence");
            unavailable();
          }
          sql.exec("RELEASE evidence");
        }
      });
    } catch (error) {
      // Even when revocation fails, never permit a clean idle restart.
      sql.prepare("UPDATE resident SET stopped=1 WHERE epoch=?").run(epoch);
      throw error;
    }
    draining = drain;
  }
  function attempt() {
    const row = own(),
      now = db.now();
    if (Number(row.attempts) >= 3) {
      stop();
      throw Error("exhausted");
    }
    check(row.attempted === null || now >= Number(row.attempted) + 60000);
    sql
      .prepare("UPDATE resident SET attempts=attempts+1,attempted=?,last=? WHERE epoch=?")
      .run(now, now, epoch);
  }
  function retryable() {
    const row = own();
    check(row.child === null && safeIdle());
    if (Number(row.attempts) >= 3) {
      stop();
      return false;
    }
    return true;
  }
  function child(pid: number | null) {
    const changed = sql
      .prepare("UPDATE resident SET child=? WHERE epoch=? AND owner=? AND child IS ?")
      .run(pid, epoch, process.pid, ownedChild).changes;
    if (pid !== null) check(changed === 1);
    ownedChild = pid;
  }
  function begin(attempt?: string) {
    const token = opaque();
    const digest = attempt ? hash(attempt) : null;
    db.tx(() => {
      own();
      check(management(sql)?.running === null);
      check(
        sql
          .prepare(
            "UPDATE management SET running=?,digest=coalesce(?,digest),result=CASE WHEN ? IS NULL THEN result ELSE 'pending' END WHERE running IS NULL",
          )
          .run(token, digest, digest).changes === 1,
      );
    });
    return (result: "succeeded" | "idle_closed" | "denied" | "stopped", guard: () => void) => {
      db.tx(() => {
        const row = management(sql);
        check(
          row?.running === token &&
            (!digest || (row.digest === digest && row.result === "pending")),
        );
        check(
          sql.prepare("SELECT 1 FROM resident WHERE epoch=? AND owner=?").get(epoch, process.pid),
        );
        if (result === "succeeded")
          check(
            sql
              .prepare("UPDATE resident SET attempts=0,attempted=NULL,last=? WHERE epoch=?")
              .run(db.now(), epoch).changes === 1,
          );
        check(
          sql
            .prepare(
              "UPDATE management SET running=NULL,result=CASE WHEN result='pending' THEN ? ELSE result END WHERE running=?",
            )
            .run(result, token).changes === 1,
        );
        guard();
      });
    };
  }
  function lookup(attempt?: string) {
    const row = management(sql);
    if (!attempt) return "unknown";
    return row?.digest === hash(attempt) ? row.result : "unknown";
  }
  function safeIdle() {
    verifyHistory(sql, c);
    return (
      idle(sql) &&
      !sql
        .prepare(
          "SELECT 1 FROM sender WHERE NOT EXISTS(SELECT 1 FROM messages WHERE messages.key=sender.key) LIMIT 1",
        )
        .get()
    );
  }
  return {
    acquire,
    own,
    monitorOwner,
    stop,
    attempt,
    retryable,
    child,
    begin,
    lookup,
    idle: safeIdle,
  };
}
type Child = {
  pid: number;
  alive: () => boolean;
  ready: () => Promise<boolean | Probe>;
  stop: () => Promise<void>;
};
export function supervise(
  state: ReturnType<typeof residentState>,
  now: () => number,
  close: () => void,
  launch: (record: RecordEvent) => Promise<Child>,
  record: RecordEvent = () => {},
  mono = now,
  interrupt?: (cause: "child" | "stale" | "unknown" | "owner") => boolean,
) {
  let child: Child | undefined,
    ready = false,
    stopped = false,
    startTime: number | undefined,
    last = 0;
  let checking: Promise<void> | undefined;
  let attaching: { started: boolean; lost: boolean; fail: () => void } | undefined;
  let shutdown: Promise<void> | undefined;
  function closeAll() {
    shutdown ??= shutdownChild();
    return shutdown;
  }
  async function shutdownChild() {
    if (stopped) return;
    stopped = true;
    ready = false;
    try {
      close();
    } finally {
      if (child) {
        await child.stop();
        state.child(null);
      }
    }
  }
  async function start(reserved = false) {
    check(!stopped && !child);
    if (!reserved) state.attempt();
    state.child(-1);
    startTime = now();
    try {
      child = await launch(record);
    } catch (error) {
      startTime = undefined;
      throw error;
    }
    if (stopped) {
      await child.stop();
      state.child(null);
      return;
    }
    state.child(child.pid);
  }
  function starting(until = Infinity) {
    return (
      !stopped &&
      !ready &&
      startTime !== undefined &&
      (!child || child.alive()) &&
      now() < Math.min(startTime + 60000, until)
    );
  }
  let temporary = false;
  let due: number | undefined;
  function tick() {
    const at = mono();
    record("tick", null, due === undefined ? null : at - due);
    due = at + 1000;
    if (checking) return checking;
    if (stopped || !child || attaching?.lost) return Promise.resolve();
    checking = probe(child).finally(() => {
      checking = undefined;
    });
    return checking;
  }
  function fresh() {
    const age = now() - last;
    return ready && !stopped && !attaching?.lost && age >= 0 && age < 5000;
  }
  function invalidate() {
    if (!attaching || attaching.lost) return;
    attaching.lost = true;
    record("closure", "stale");
    close();
  }
  async function probe(current: Child) {
    try {
      state.monitorOwner();
      record("age", null, ready ? now() - last : null);
      const begin = mono();
      const result = current.alive()
        ? await current.ready().catch(() => "unknown" as const)
        : "child_exit";
      const duration = mono() - begin;
      const code = !current.alive()
        ? "child_exit"
        : result === true
          ? "200"
          : result === false
            ? "unknown"
            : result;
      const status = code === "200" && duration >= 1500 ? "timeout" : code;
      record("probe", status, duration);
      if (stopped) return;
      state.monitorOwner();
      if (status === "200" && current.alive() && (ready || starting())) {
        if (ready && !fresh() && interrupt?.("stale")) return await closeAll();
        if (attaching?.started && !fresh()) invalidate();
        if (!attaching?.lost) {
          ready = true;
          last = now();
        }
        return;
      }
      if (starting()) return;
      const idle = state.idle();
      record("closure", status === "child_exit" ? "exit" : "probe");
      record("idle", idle);
      if (interrupt?.(status === "child_exit" ? "child" : "stale")) return await closeAll();
      if (attaching) {
        if (idle && (status === "timeout" || status === "connect_error") && current.alive()) {
          attaching.lost = true;
          close();
          return;
        }
        attaching.fail();
      } else if (idle && current.alive() && (status === "timeout" || status === "connect_error")) {
        temporary = true;
      } else if (!idle) {
        record("stop", "supervisor");
        state.stop();
      }
      await closeAll();
    } catch (error) {
      if (!stopped) {
        record("closure", "unknown");
        if (interrupt?.(error instanceof OwnershipFailure ? "owner" : "unknown"))
          return await closeAll();
        if (attaching) attaching.fail();
        else state.stop();
      }
      await closeAll();
    }
  }
  return {
    start,
    tick,
    bind: (operation: typeof attaching) => {
      attaching = operation;
    },
    checking: () => checking,
    alive: () => !!child && child.alive() && !stopped,
    invalidate,
    close: () => {
      if (!stopped) record("closure", "stop");
      return closeAll();
    },
    starting,
    ready: (until = Infinity) => !!child && child.alive() && fresh() && now() < until,
    closed: () => stopped,
    temporary: () => temporary,
  };
}

import { lifecycle, managementFiles, verifyOwner } from "./drain.ts";
import { Ledger as Store } from "./ledger.ts";
import { directBudget } from "./limits.ts";
import { databaseFiles, type Files, type prepareDirect } from "./trial.ts";

const hash = (id: string) => createHash("sha256").update(id).digest("hex");
function verifyOriginal(sql: DatabaseSync, identity: NonNullable<Files["identity"]>, name: string) {
  const id = identity(name);
  check(
    id &&
      sql.prepare("SELECT fingerprint FROM originals WHERE name=?").get(name)?.fingerprint ===
        hash(id),
  );
}
export function openResident(
  path: string,
  trial: ReturnType<typeof prepareDirect>,
  files: Files,
  registration: ReturnType<Ledger["current"]>,
  control: Control & { init: () => void },
  alive: Alive,
  now: () => number,
  init: boolean,
  serving = false,
) {
  const { config: c, raw } = trial;
  check(c.profile === "daily" && files.identity);
  const identity = files.identity;
  if (init) {
    check(files.fresh());
    const transfer = control.approval?.begin(dirname(resolve(path)), trial, alive, now());
    const db = new Store(path, () => registration, now, undefined, undefined, "daily");
    try {
      const life = lifecycle(
        db,
        raw,
        () => {},
        () => {},
        identity,
      );
      life.claimAttachment(identity("attach.json"));
      directBudget(
        db,
        c,
        () => 0,
        () => true,
      );
      residentState(db, c, control, true);
      if (transfer) {
        const u = transfer.seed;
        db.tx(() => {
          db.sql
            .prepare("UPDATE usage SET launches=?,retries=?,cents=?,forecast=?,last=?,reported=?")
            .run(u.launches, u.retries, u.cents, u.forecast, u.last, u.reported);
          db.sql.prepare("UPDATE resident SET attempts=?,attempted=?").run(u.attempts, u.attempted);
        });
      }
      control.init();
      if (control.resources)
        for (const name of managementFiles) {
          const id = control.resources(name);
          check(id);
          db.sql.prepare("INSERT INTO originals VALUES(?,?)").run(name, hash(id));
        }
      const id = identity(databaseFiles[0]);
      check(id);
      db.close();
      transfer?.commit(id);
    } finally {
      db.close();
    }
    return;
  }
  check(!files.fresh());
  const initial = new Map(databaseFiles.map((name) => [name, identity(name)]));
  const db = new Store(
    path,
    () => registration,
    now,
    (sql) => {
      const owner = verifyOwner(sql, raw, alive, (name) => initial.get(name));
      control.approval?.current(dirname(resolve(path)), sql);
      const row = verifyResident(sql, c, control, now(), alive, trial.seal);
      check(
        Number.isSafeInteger(row.attempts) &&
          Number(row.attempts) >= 0 &&
          Number(row.attempts) <= 3 &&
          (row.attempts === 0
            ? row.attempted === null
            : Number.isSafeInteger(row.attempted) && Number(row.attempted) <= now()),
      );
      const delay = Number(row.attempted) + 60000 - now();
      if (serving && row.attempted !== null && Number(row.attempts) < 3 && delay > 0)
        throw new RetryAfter(delay);
      for (const name of ["receiver", "forwarder", "bot", "seal", "attach.json"])
        verifyOriginal(sql, identity, name);
      if (control.resources)
        for (const name of managementFiles) verifyOriginal(sql, control.resources, name);
      return () => {
        owner();
        for (const [name, id] of initial) check(identity(name) === id);
        check(control.allowed() && files.read("trial.json") === raw);
      };
    },
    { raw },
    "daily",
  );
  try {
    const state = residentState(db, c, control);
    state.acquire(alive, () => {
      for (const [name, id] of initial) {
        const actual = identity(name);
        if (id) check(id === actual);
        else if (actual) {
          check(databaseFiles.slice(1, 3).includes(name));
          db.sql
            .prepare("INSERT OR REPLACE INTO originals VALUES(?,?)")
            .run(name, createHash("sha256").update(actual).digest("hex"));
        }
      }
    });
    return { db, state };
  } catch (error) {
    db.close();
    throw error;
  }
}

import { inspectStorage, openStorage } from "./storage.ts";

export function stopResident(
  path: string,
  c: Config,
  files: Files,
  control: Control & { approval: ReturnType<typeof approvalLock>; disabled: () => boolean },
  alive: Alive,
  now: () => number,
) {
  check(c.profile === "daily" && files.identity);
  const identity = files.identity,
    raw = files.read("trial.json"),
    root = dirname(resolve(path));
  let last = now(),
    epoch: number | undefined;
  const initial = new Map(databaseFiles.map((name) => [name, identity(name)]));
  function validate(sql: DatabaseSync, stopped: boolean) {
    control.approval.current(root, sql);
    const absent = verifyOwner(sql, raw, alive, (name) => initial.get(name));
    verifyHistory(sql, c, files.read(c.seal));
    check(
      sql.prepare("PRAGMA quick_check").get()?.quick_check === "ok" &&
        !sql.prepare("PRAGMA foreign_key_check").get(),
    );
    const row = sql.prepare("SELECT * FROM resident WHERE singleton=1").get();
    const usage = sql.prepare("SELECT last FROM usage WHERE approval=?").get(c.approval);
    check(
      row &&
        usage &&
        row.config === fingerprint(c) &&
        row.stopped === Number(stopped) &&
        typeof row.epoch === "number" &&
        Number.isSafeInteger(row.epoch) &&
        row.epoch >= 0 &&
        typeof row.owner === "number" &&
        Number.isSafeInteger(row.owner) &&
        (row.epoch === 0
          ? row.owner === 0
          : row.owner > 0 && row.owner === sql.prepare("SELECT pid FROM owner").get()?.pid) &&
        typeof row.last === "number" &&
        typeof usage.last === "number",
    );
    epoch ??= row.epoch;
    check(row.epoch === epoch);
    if (stopped)
      check(
        !sql
          .prepare(
            "SELECT 1 FROM jobs WHERE state IN ('queued','sending') UNION ALL SELECT 1 FROM subscriptions WHERE state!='off'",
          )
          .get(),
      );
    const filesToCheck = [
      "receiver",
      "forwarder",
      "bot",
      "seal",
      "attach.json",
      ...managementFiles,
    ];
    const original = new Map(filesToCheck.map((name) => [name, identity(name)]));
    for (const name of filesToCheck) verifyOriginal(sql, identity, name);
    const recheck = () => {
      control.approval.verify();
      check(files.read("trial.json") === raw && (stopped ? control.disabled() : control.allowed()));
      for (const [name, id] of original) check(id && identity(name) === id);
      absent();
      check(
        (!row.owner || !alive(Number(row.owner))) &&
          (row.child === null ||
            (typeof row.child === "number" &&
              Number.isSafeInteger(row.child) &&
              row.child > 0 &&
              !alive(row.child))),
      );
      const at = now();
      check(
        Number.isSafeInteger(at) &&
          at >= last &&
          at >= Number(usage.last) &&
          at >= Number(row.last),
      );
      last = at;
    };
    recheck();
    return recheck;
  }
  function verify(stopped: boolean) {
    return (sql: DatabaseSync) => {
      const absent = validate(sql, stopped);
      return () => {
        absent();
        control.approval.verify();
        for (const [name, id] of initial) check(identity(name) === id);
        check(stopped ? control.disabled() : control.allowed());
      };
    };
  }
  if (!control.disabled()) {
    const sql = openStorage(path, verify(false), { raw });
    try {
      sql.exec("PRAGMA synchronous=FULL; BEGIN IMMEDIATE");
      const ids = databaseFiles.map(identity);
      function same() {
        for (const [i, name] of databaseFiles.entries()) {
          check(ids[i] === identity(name));
          if (initial.get(name)) check(ids[i] === initial.get(name));
          else if (ids[i]) check(i === 1 || i === 2);
        }
      }
      same();
      validate(sql, false);
      same();
      control.disable();
      check(control.disabled());
      const id = identity("operation.json");
      check(
        id &&
          sql
            .prepare("UPDATE originals SET fingerprint=? WHERE name='operation.json'")
            .run(hash(id)).changes === 1,
      );
      check(
        epoch !== undefined &&
          sql
            .prepare("UPDATE resident SET stopped=1,last=? WHERE epoch=? AND stopped=0")
            .run(last, epoch).changes === 1,
      );
      sql.prepare("UPDATE usage SET last=? WHERE approval=?").run(last, c.approval);
      isolateStopped(sql);
      validate(sql, true);
      same();
      sql.prepare("UPDATE resident SET last=?").run(last);
      sql.prepare("UPDATE usage SET last=? WHERE approval=?").run(last, c.approval);
      sql.exec("COMMIT");
    } finally {
      sql.close();
    }
    for (const name of databaseFiles.slice(1)) {
      const id = identity(name);
      check(!id || id === initial.get(name));
      initial.set(name, id);
    }
  }
  inspectStorage(path, verify(true), { raw });
  return "stopped";
}
