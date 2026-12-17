import { z } from "zod";
import { check, type Ledger } from "./ledger.ts";
import { type Files, readTrial } from "./trial.ts";
export function budget(
  db: Ledger,
  initial: ReturnType<typeof readTrial>,
  files: Files,
  wall: () => number,
  mono: () => number,
) {
  const c = initial.config;
  const sql = db.sql;
  db.tx(() => {
    sql.exec(
      "CREATE TABLE reservations(id TEXT PRIMARY KEY,kind TEXT,at_ms INTEGER); CREATE TABLE usage(launches INTEGER,reads INTEGER,cents INTEGER)",
    );
    sql.prepare("INSERT INTO usage VALUES(?,?,?)").run(c.launches, c.reads, c.cents);
  });
  function totals() {
    return sql.prepare("SELECT * FROM usage").get() as {
      launches: number;
      reads: number;
      cents: number;
    };
  }
  let phase: "active" | "drain" | "stop" = "active";
  const start = wall(),
    origin = mono();
  let last = start,
    tick = origin,
    reported = c.start;
  function stop() {
    phase = "stop";
  }
  function drain() {
    if (phase === "active") phase = "drain";
  }
  function inspect(reserved = false) {
    if (phase === "stop") return phase;
    try {
      const w = wall(),
        m = mono();
      check(w >= last && m >= tick && JSON.stringify(initial) === JSON.stringify(readTrial(files)));
      last = w;
      tick = m;
      const effective = Math.max(w, start + m - origin);
      const u = totals();
      if (effective >= c.end || (!reserved && u.launches >= 20)) stop();
      else if (effective >= c.end - 600000) drain();
    } catch {
      stop();
    }
    return phase;
  }
  let starting: symbol | undefined;
  const state = (slot?: symbol) => inspect(slot !== undefined && slot === starting);
  function usage(input: unknown) {
    try {
      const u = z
        .strictObject({
          at: z.int(),
          cents: z.int().min(totals().cents).max(2000),
          forecast: z.int().nonnegative(),
          orca: z.literal(0),
          confirmed: z.literal(true),
          extra: z.int().min(0).max(20),
          extraReads: z.int().nonnegative(),
        })
        .parse(input);
      check(
        state() === "active" && u.at >= reported && u.at <= wall() && u.cents + u.forecast <= 3000,
      );
      db.tx(() => {
        check(Number.isSafeInteger(totals().reads + u.extraReads));
        sql
          .prepare("UPDATE usage SET launches=launches+?,reads=reads+?,cents=?")
          .run(u.extra, u.extraReads, u.cents);
      });
      reported = u.at;
    } catch {
      stop();
    }
    return state();
  }
  function reserve<T>(
    id: string,
    kind: "manual" | "post" | "run" | "read",
    action: (slot?: symbol) => T,
  ) {
    check(!starting);
    db.tx(() => {
      check(state() === "active" && id.trim() && id.length <= 128);
      const before = totals();
      check(before.launches < 20);
      if (kind === "read") check(Number.isSafeInteger(before.reads + 1));
      sql.prepare("INSERT INTO reservations VALUES(?,?,?)").run(id, kind, wall());
      sql
        .prepare("UPDATE usage SET launches=launches+?,reads=reads+?")
        .run(Number(kind !== "read"), Number(kind === "read"));
    });
    try {
      check(inspect(true) === "active");
      starting = Symbol();
      return action(kind === "post" || kind === "run" ? starting : undefined);
    } finally {
      starting = undefined;
      if (totals().launches >= 20) stop();
    }
  }
  return { reserve, totals, state, usage, stop, drain };
}
