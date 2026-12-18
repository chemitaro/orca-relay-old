import { z } from "zod";
import { automation, type Raw } from "./automation.ts";
import { localHost } from "./bridge.ts";
import { budget } from "./budget.ts";
import { restrict } from "./case.ts";
import { lifecycle } from "./drain.ts";
import { deliver } from "./event.ts";
import { check, type Ledger, opaque, type Registration } from "./ledger.ts";
import { handle, type Side } from "./mcp.ts";
import { monitor } from "./monitor.ts";
import { readReceipt, receiptJournal } from "./receipt.ts";
import { invokeTool } from "./service.ts";
import { type directSchema, type Files, prepare, type Trial } from "./trial.ts";
import { type Network, TrialSubscriptions } from "./webhook.ts";

const outgoing = new WeakMap<Response, () => boolean>();
export function guardReply(response: Response, valid: () => boolean) {
  outgoing.set(response, valid);
  return response;
}
export function mayReply(response: Response) {
  return outgoing.get(response)?.() ?? true;
}
type Boundary = {
  files: (path: string) => Files;
  now: () => number;
  mono: () => number;
  network: Network;
  database: (r: Registration) => Ledger;
  execute: (file: string) => Raw;
  listen: (
    port: number,
    handle: (r: Request) => Promise<Response>,
  ) => Promise<(reply?: Request) => void>;
};
export function registration(
  c: Omit<Trial, "version"> | z.infer<typeof directSchema>,
): Registration {
  const party = (s: string, connection: string) => ({
    connection,
    producer: `${c.trial}-${s}`,
    subject: `${s}-${c.owner}`,
    read: true,
    write: true,
  });
  return {
    id: c.context,
    tenant: c.trial,
    conversation: `room-${c.context}`,
    generation: c.generation,
    range: c.range,
    scope: c.scope,
    until: c.end,
    due: c.due,
    active: true,
    dot: party("dot", c.connection),
    orca: party("bot", `bot-${c.context}`),
  };
}
export async function startB(args: string[], b: Boundary) {
  check(args.length === 2 && args[0] === "--enable-b" && args[1]);
  const files = b.files(args[1]),
    credentials = new Map(
      ["forwarder", "bot", "seal"].map((name) => [name, files.identity?.(name)]),
    ),
    trial = prepare(files, b.now()),
    c = trial.config;
  const db = b.database(registration(c));
  let closeBot: (() => void) | undefined, closeDot: ((reply?: Request) => void) | undefined;
  let finalReply: Request | undefined;
  try {
    const trace = receiptJournal(db);
    const life = lifecycle(
      db,
      trial.raw,
      () => closeBot?.(),
      () => {
        const close = closeDot;
        closeDot = undefined;
        close?.(finalReply);
      },
      files.identity
        ? (name) => {
            const id = files.identity?.(name);
            if (credentials.has(name)) check(id && id === credentials.get(name));
            return id;
          }
        : undefined,
    );
    const quota = budget(db, trial, files, b.now, b.mono);
    function reserve<T>(id: string, kind: "run" | "post", action: (slot?: symbol) => T) {
      try {
        return quota.reserve(id, kind, action);
      } finally {
        sync();
      }
    }
    const h = new TrialSubscriptions(
      db,
      Buffer.from(trial.seal, "base64"),
      b.network,
      () => active(),
      (write) => reserve(opaque(), "post", write),
    );
    h.onChallenge = (event) =>
      db.tx(() => {
        check(active());
        db.sql.prepare("INSERT INTO reservations VALUES(?, 'challenge', ?)").run(event, b.now());
      });
    function active(slot?: symbol) {
      return life.state() === "active" && quota.state(slot) === "active";
    }
    let tools = false,
      events = false,
      pending = 0,
      busy = false,
      closing = false;
    const connected = (slot?: symbol) => active(slot) && !!h.active();
    function invalidate() {
      sync();
      if (life.state() === "active") stop();
    }
    const bot = automation(
      db,
      () => JSON.parse(files.read("attach.json")),
      b.execute(c.executable),
      connected,
      (id, fn) => reserve(id, "run", fn),
      () => active() && h.row()?.state === "checking",
      invalidate,
      () => h.row()?.revision,
      sync,
    );
    const enabled = () => !!closeBot && connected() && bot.attached();
    const control = restrict(db, enabled);
    function stop() {
      quota.stop();
      life.stop();
    }
    function drain() {
      quota.drain();
      life.drain();
    }
    let window:
      | { until: number; subscription: string; id: string; mono: number; attachment: string }
      | undefined;
    function isolate(id: string) {
      sync();
      if (!active()) return;
      const row = h.row(),
        m = db.find("id=?", id);
      if (row?.state !== "active" || !m || !db.valid(m) || !m.task_ref) return stop();
      const expires = db.sql
        .prepare("SELECT expires FROM tasks WHERE id=?")
        .get(m.task_ref)?.expires;
      if (typeof expires !== "number") return stop();
      window = {
        id,
        subscription: JSON.stringify(row),
        mono: b.mono() + 120000,
        attachment: files.read("attach.json"),
        until: Math.min(b.now() + 120000, c.due, c.end - 600000, row.until, expires),
      };
      life.receiptOnly();
      sync();
    }
    function sync() {
      if (life.state() === "stop") return;
      const phase = quota.state();
      if (phase === "stop") return stop();
      if (phase === "drain") return drain();
      if (life.state() === "receipt_only") {
        const row = h.row();
        const m = window && db.find("id=?", window.id);
        try {
          if (
            !window ||
            b.now() >= window.until ||
            b.mono() >= window.mono ||
            JSON.stringify(row) !== window.subscription ||
            !m ||
            !db.valid(m) ||
            files.read("attach.json") !== window.attachment
          )
            stop();
        } catch {
          stop();
        }
        return;
      }
      h.active();
      if (h.expired() || h.row()?.state === "off") return stop();
      if (h.row()?.state === "active") {
        try {
          if (!bot.verify()) {
            if (quota.state() === "drain") return drain();
            stop();
          }
        } catch {
          stop();
        }
      }
    }
    async function track<T>(action: () => Promise<T>) {
      pending++;
      try {
        return await action();
      } finally {
        pending--;
        if (closing && !pending) db.close();
      }
    }
    async function http(side: Side, r: Request) {
      sync();
      const initialPhase = life.state();
      const subscription = h.row();
      const only = () => life.state() === "receipt_only";
      let receiptCheck = () => true;
      const record = trace(r);
      const denied = () => record.reply(new Response(null, { status: 503 }));
      if (life.state() === "stop" || (side === "orca" && !enabled())) return denied();
      let subscribe = false,
        drainAllowed = false;
      const response = await handle(
        side,
        { trial, host: localHost(side === "dot" ? c.dotPort : c.botPort), origin: c.origin },
        r,
        b.now,
        (method, args) => {
          if (method === "events/unsubscribe") {
            check(h.row());
            const out = h.unsubscribe(args);
            drain();
            return out;
          }
          if (method === "events/subscribe") subscribe = true;
          if (only()) check(side === "dot" && method === "get_receipt");
          else check(method.startsWith("events/") ? active() : enabled());
          try {
            if (method === "get_receipt") {
              const receipt = readReceipt(db, side, args);
              if (!("code" in receipt)) {
                const revision = subscription?.revision;
                const m = db.find("id=?", receipt.message_id);
                check(m && (side !== "dot" || m.from === side));
                receiptCheck = () =>
                  db.valid(m) &&
                  db.current()[side].read &&
                  h.row()?.revision === revision &&
                  h.row()?.life === subscription?.life &&
                  h.row()?.state === "active";
                check(receiptCheck());
                if (only()) {
                  record.checked(method, "ok");
                  return { ...receipt, phase: "receipt_only" };
                }
              }
              record.checked(method, "code" in receipt ? receipt.code : "ok");
              return receipt;
            }
            const value = invokeTool(h, side, method, args);
            record.checked(method, "ok");
            return value;
          } catch (error) {
            record.checked(method, "denied");
            throw error;
          }
        },
        (method, params) => {
          sync();
          if (only())
            return (
              initialPhase === "receipt_only" &&
              side === "dot" &&
              ([
                "initialize",
                "notifications/initialized",
                "ping",
                "events/unsubscribe",
                "tools/list",
              ].includes(method) ||
                (method === "tools/call" && (params as { name?: unknown })?.name === "get_receipt"))
            );
          drainAllowed =
            side === "dot" &&
            ["initialize", "notifications/initialized", "ping", "events/unsubscribe"].includes(
              method,
            );
          return active() || (life.state() === "drain" && drainAllowed);
        },
        only,
      );
      const failed = subscribe && h.row()?.state === "off" && active();
      if (failed) finalReply = r;
      sync();
      if (failed) return record.reply(response);
      function permitted() {
        if (closing) return false;
        sync();
        if (only() || initialPhase === "receipt_only")
          return only() && initialPhase === "receipt_only" && receiptCheck();
        return (
          (life.state() === "active" || (life.state() === "drain" && drainAllowed)) &&
          receiptCheck()
        );
      }
      if (side === "dot" && response.status === 200 && active()) {
        const msg = await response.clone().json();
        if (!permitted()) return denied();
        if (msg.result?.tools?.length === 5) tools = true;
        if (msg.result?.events?.length === 1) events = true;
      }
      if (response.ok) {
        if (!permitted()) return denied();
        outgoing.set(response, permitted);
      }
      return record.reply(response);
    }
    async function admin(command: string, data?: unknown) {
      sync();
      if (command === "stop") return stop();
      if (command === "status") {
        const status = {
          ...quota.totals(),
          challenges: Number(
            db.sql.prepare("SELECT count(*) n FROM reservations WHERE kind='challenge'").get()?.n,
          ),
          phase: life.state(),
          pending: pending - 1,
        };
        const row = h.row();
        return {
          ...status,
          subscription: row?.state ?? "none",
          subscription_until: row?.state === "active" ? new Date(row.until).toISOString() : null,
          attached: enabled(),
        };
      }
      if (command === "receipt") {
        check(files.read("trial.json") === trial.raw);
        return life.receipt(data);
      }
      if (command === "jobs") return db.jobs();
      if (command === "notices") return monitor(db);
      if (command === "drain") return drain();
      if (command === "usage" && life.state() !== "stop") return quota.usage(data);
      check(active());
      if (command === "arm") {
        check(tools && events);
        return h.arm();
      }
      if (command === "reserve") {
        const p = z
          .strictObject({ kind: z.enum(["manual", "read"]), id: z.string().min(1).max(100) })
          .parse(data);
        return quota.reserve(`manual-${p.id}`, p.kind, () => ({ reserved: true }));
      }
      if (command === "attach") {
        z.strictObject({ saved: z.literal(true) }).parse(data);
        check(events && tools && connected());
        try {
          const attachment = files.identity?.("attach.json");
          await bot.attach();
          sync();
          check(connected());
          life.claimAttachment(attachment);
          sync();
          check(connected());
          const close = await b.listen(c.botPort, (r) => track(() => http("orca", r)));
          try {
            sync();
            check(connected());
            closeBot = close;
          } finally {
            if (!closeBot) close();
          }
        } catch (e) {
          invalidate();
          throw e;
        }
        return;
      }
      if (command === "display") return bot.display(data);
      if (command === "control") return control(z.string().parse(data));
      throw Error("denied");
    }
    function permitNotification(slot?: symbol) {
      if (!active(slot) || !bot.attached()) return false;
      try {
        return bot.verify(slot);
      } catch {
        // Remember a failed check even if the next read succeeds before sync.
        quota.stop();
        return false;
      }
    }
    async function tick() {
      sync();
      if (busy || !enabled()) return;
      busy = true;
      try {
        monitor(db);
        for (const job of db.jobs()) {
          sync();
          if (!enabled()) break;
          if (job.state !== "queued") continue;
          const id = String(job.id),
            m = db.delivery(id);
          if (!m) continue;
          if (m.from === "orca") await deliver(h, id, permitNotification, sync);
          else {
            await bot.dispatch(id);
            if (
              db.sql
                .prepare(
                  "SELECT 1 FROM jobs WHERE id=? AND state='held' AND reason='effect_unknown'",
                )
                .get(id)
            )
              isolate(id);
          }
        }
      } finally {
        busy = false;
        sync();
      }
    }
    closeDot = await b.listen(c.dotPort, (r) => track(() => http("dot", r)));
    sync();
    check(active());
    return {
      admin: (command: string, data?: unknown) =>
        track(async () => {
          try {
            return await admin(command, data);
          } finally {
            sync();
          }
        }),
      tick: () => track(tick),
      close() {
        if (!closing) {
          closing = true;
          try {
            stop();
          } finally {
            if (!pending) db.close();
          }
        }
      },
    };
  } catch (e) {
    closeBot?.();
    closeDot?.();
    db.close();
    throw e;
  }
}
