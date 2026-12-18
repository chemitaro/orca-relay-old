import { z } from "zod";
import { check, type Ledger } from "./ledger.ts";
import type { directSchema } from "./trial.ts";

export type Config = z.infer<typeof directSchema>;
export function directBudget(
  db: Ledger,
  c: Config,
  mono: () => number,
  healthy: () => boolean,
  resuming = false,
) {
  const { sql } = db;
  const origin = mono(),
    start = db.now();
  let tick = origin,
    phase: "active" | "drain" | "stop" = "active",
    starting: symbol | undefined;
  if (!resuming)
    db.tx(() => {
      sql.exec(`CREATE TABLE usage(approval TEXT PRIMARY KEY,launches INTEGER,retries INTEGER,cents INTEGER,forecast INTEGER,last INTEGER,reported INTEGER);
 CREATE TABLE charges(extra INTEGER,cents INTEGER,forecast INTEGER,reported INTEGER);
 CREATE TABLE reservations(id TEXT PRIMARY KEY,kind TEXT,at_ms INTEGER);
 CREATE TABLE warnings(kind TEXT,deadline INTEGER,lead INTEGER,PRIMARY KEY(kind,deadline,lead));`);
      sql
        .prepare("INSERT INTO usage VALUES(?,?,0,?,?,?,?)")
        .run(c.approval, c.launches, c.cents, c.forecast, start, c.start);
    });
  function totals() {
    const u = sql
      .prepare("SELECT launches,retries,cents,forecast,last,reported FROM usage WHERE approval=?")
      .get(c.approval);
    check(
      u &&
        Object.values(u).every((n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0),
    );
    return u as Record<"launches" | "retries" | "cents" | "forecast" | "last" | "reported", number>;
  }
  function stop() {
    phase = "stop";
  }
  function drain() {
    if (phase === "active") phase = "drain";
  }
  function state(slot?: symbol): "active" | "drain" | "stop" {
    if (phase === "stop") return phase;
    try {
      const u = totals(),
        w = db.now(),
        m = mono();
      check(
        healthy() &&
          m >= tick &&
          w >= u.last &&
          u.cents <= c.costLimit &&
          u.cents + u.forecast <= c.forecastLimit &&
          u.retries <= c.retryLimit,
      );
      tick = m;
      if (w > u.last) sql.prepare("UPDATE usage SET last=?").run(w);
      const now = Math.max(w, start + m - origin);
      if (
        now >= Math.min(c.keyUntil, c.approvalUntil, c.end) ||
        u.launches > c.launchLimit ||
        (u.launches === c.launchLimit && (!slot || slot !== starting))
      )
        stop();
      else if (now >= Math.min(c.due, c.cutoff, c.end - 600000)) drain();
    } catch {
      stop();
    }
    return phase;
  }
  function reserve<T>(
    id: string,
    kind: "manual" | "run" | "post" | "retry",
    action: (slot: symbol) => T,
  ) {
    check(!starting && state() === "active");
    db.tx(() => {
      const u = totals();
      check(id && u.launches < c.launchLimit && (kind !== "retry" || u.retries < c.retryLimit));
      sql.prepare("INSERT INTO reservations VALUES(?,?,?)").run(id, kind, db.now());
      sql
        .prepare("UPDATE usage SET launches=launches+1,retries=retries+?")
        .run(Number(kind === "retry"));
    });
    starting = Symbol();
    try {
      check(state(starting) === "active");
      return action(starting);
    } finally {
      starting = undefined;
      state();
    }
  }
  function usage(input: unknown) {
    try {
      const u = totals();
      const p = z
        .strictObject({
          at: z.int().min(u.reported).max(db.now()),
          cents: z.int().min(u.cents).max(c.costLimit),
          forecast: z.int().nonnegative(),
          extra: z.int().nonnegative(),
          orca: z.literal(0),
          confirmed: z.literal(true),
        })
        .parse(input);
      check(state() !== "stop" && p.cents + p.forecast <= c.forecastLimit);
      db.tx(() => {
        sql.prepare("INSERT INTO charges VALUES(?,?,?,?)").run(p.extra, p.cents, p.forecast, p.at);
        sql
          .prepare("UPDATE usage SET launches=launches+?,cents=?,forecast=?,reported=?")
          .run(p.extra, p.cents, p.forecast, p.at);
      });
      return state();
    } catch {
      stop();
      throw Error("denied");
    }
  }
  function warn(subscription?: number) {
    const insert = sql.prepare("INSERT OR IGNORE INTO warnings VALUES(?,?,?)");
    for (const [kind, end] of [
      ["key", c.keyUntil],
      ["approval", c.approvalUntil],
      ["subscription", subscription],
    ] as const) {
      if (!end) continue;
      for (const lead of kind === "subscription" ? [600000] : [86400000, 3600000])
        if (db.now() >= end - lead) insert.run(kind, end, lead);
    }
  }
  return {
    state,
    reserve,
    stop,
    drain,
    usage,
    totals,
    warn,
    notices: () => sql.prepare("SELECT * FROM warnings").all(),
  };
}

export function trialWindow(db: Ledger, c: Config) {
  let earliest = Infinity,
    attached: number | undefined,
    subscribed: number | undefined;
  return (until: number, ready = false) => {
    const now = db.now();
    if (c.profile === "daily") return now < Math.min(c.due, until);
    earliest = Math.min(earliest, until);
    subscribed ??= now;
    if (ready) attached ??= now;
    const task = db.sql.prepare("SELECT request,expires FROM tasks LIMIT 1").get();
    const evidence = (kind: string) =>
      task
        ? db.sql
            .prepare("SELECT min(at) at FROM evidence WHERE id=? AND kind=?")
            .get(task.request, kind)?.at
        : null;
    const accepted = evidence("callback_accepted"),
      fetched = evidence("fetch");
    const [start, minutes, later] =
      typeof fetched === "number"
        ? [fetched, 24, 0]
        : typeof accepted === "number"
          ? [accepted, 10, 24]
          : attached !== undefined
            ? [attached, 10, 34]
            : [subscribed, 3, 44];
    const deadline = start + minutes * 60000;
    return (
      now >= start &&
      now < deadline &&
      deadline + (later + 1) * 60000 <
        Math.min(
          earliest,
          c.due,
          c.cutoff,
          c.keyUntil,
          c.approvalUntil,
          Number(task?.expires ?? Infinity),
        )
    );
  };
}
