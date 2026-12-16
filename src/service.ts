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
) {
  const { db } = h;
  let running = true;
  const enabled = (s: Side) =>
    running && allowed(s) && db.current().active && db.now() < db.current().until;
  db.sql.exec("UPDATE jobs SET state='held' WHERE state='sending'");
  function invoke(side: Side, method: string, args: unknown) {
    check(enabled(side));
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
  return {
    async http(side: Side, a: Auth, r: Request) {
      if (!enabled(side)) return new Response(null, { status: 503 });
      const response = await handle(side, a, r, db.now, (method, args) =>
        invoke(side, method, args),
      );
      return enabled(side) ? response : new Response(null, { status: 503 });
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
        else await run(db, id, () => (enabled("orca") ? contract() : null), execute);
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
