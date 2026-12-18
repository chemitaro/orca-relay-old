import { z } from "zod";
import { deliver } from "./event.ts";
import { check } from "./ledger.ts";
import { type Auth, handle, type Side } from "./mcp.ts";
import { monitor } from "./monitor.ts";
import { type Runner, run } from "./orca.ts";
import { tools } from "./schema.ts";
import { events, type Subscriptions } from "./webhook.ts";
export function assemble(
  h: Subscriptions,
  contract: () => unknown,
  execute: Runner,
  allowed: (side: Side) => boolean,
  formal: () => unknown = () => null,
  authorized: (s: Side) => boolean = allowed,
) {
  const { db } = h;
  let running = true;
  const current = (s: Side) =>
    running && authorized(s) && db.current().active && db.now() < db.current().until;
  const enabled = (s: Side) => current(s) && allowed(s);
  db.sql.exec("UPDATE jobs SET state='held' WHERE state='sending'");
  function invoke(side: Side, method: string, args: unknown) {
    check(method === "events/unsubscribe" ? current(side) : enabled(side));
    return invokeTool(h, side, method, args);
  }
  return {
    async http(side: Side, a: Auth, r: Request) {
      if (!current(side)) return new Response(null, { status: 503 });
      let admitted = false;
      const response = await handle(side, a, r, db.now, (method, args) => {
        admitted = method === "events/unsubscribe" || enabled(side);
        return invoke(side, method, args);
      });
      return current(side) && (admitted || enabled(side))
        ? response
        : new Response(null, { status: 503 });
    },
    async tick() {
      if (!running) return;
      monitor(db);
      h.active();
      for (const job of db.jobs()) {
        if (!running || job.state !== "queued") continue;
        const id = String(job.id),
          m = db.delivery(id);
        if (!m) continue;
        if (m.from === "orca") await deliver(h, id, () => enabled("dot"));
        else await run(db, id, () => (enabled("orca") ? contract() : null), execute, formal);
      }
    },
    stop() {
      running = false;
      db.tx(() => {
        db.sql.exec("UPDATE jobs SET state='held' WHERE state IN ('queued','sending')");
        const row = h.row();
        if (row) h.disable(row);
      });
    },
  };
}

export function invokeTool(
  h: Subscriptions,
  side: Side,
  method: string,
  args: unknown,
  daily?: ReturnType<typeof import("./references.ts").dailyTools>,
) {
  if (daily && side === "dot") {
    check(h.db.profile === "daily");
    switch (method) {
      case "post_message":
        return daily.post(args);
      case "get_message":
        return daily.get(args);
      case "get_receipt":
        return daily.receipt(args);
      case "claim_task":
        return daily.claim(args);
    }
  }
  const { db } = h;
  switch (method) {
    case "post_message":
      return db.post(side, args);
    case "list_messages":
      return db.list(side, args);
    case "get_message":
      return db.get(side, tools.get_message.parse(args).message_id);
    case "get_receipt":
      return db.receipt(side, args);
    case "claim_task":
      return db.claim(side, args);
    case "events/list":
      z.strictObject({}).parse(args);
      return { events };
    case "events/subscribe":
      return h.subscribe(args);
    case "events/unsubscribe":
      return h.unsubscribe(args);
    default:
      throw Error("denied");
  }
}
