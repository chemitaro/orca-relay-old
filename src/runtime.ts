import { createHash } from "node:crypto";
import { importSPKI } from "jose";
import { z } from "zod";
import { check, type Ledger, type Registration } from "./ledger.ts";
import type { Side } from "./mcp.ts";
import { monitor } from "./monitor.ts";
import { bind, contractSchema, observe, type Runner } from "./orca.ts";
import { assemble } from "./service.ts";
import { approval, ref } from "./start.ts";
import type { Verify } from "./storage.ts";
import { ensureSubscriptions, type Network, Subscriptions } from "./webhook.ts";

const party = z.strictObject({
  connection: ref,
  producer: ref,
  subject: ref,
  read: z.boolean(),
  write: z.boolean(),
});
const positive = z.int().positive();
const registration = z.strictObject({
  id: ref,
  tenant: ref,
  conversation: ref,
  generation: positive,
  scope: ref,
  range: ref,
  until: positive,
  due: positive,
  active: z.literal(true),
  orca: party,
  dot: party,
  arrivalMs: positive.optional(),
  updateMs: positive.optional(),
});
const route = approval.extend({ host: ref, origin: z.url(), port: positive.max(65535) });
const schema = z.strictObject({
  registration,
  owner: ref,
  workspace: ref,
  contract: contractSchema,
  executable: ref.startsWith("/"),
  issuer: z.url({ protocol: /^https$/ }),
  resource: z.url({ protocol: /^https$/ }),
  client: ref,
  orca: route,
  dot: route,
});
export type Inventory = {
  result: "manual" | "incomplete";
  remaining: { path: string; reason: "manual_only" | "unverified" }[];
};
type Boundary = {
  read: () => string;
  credentials: () => string;
  formal?: () => unknown;
  database: (current: () => Registration, verify?: Verify, raw?: string) => Ledger;
  network: Network;
  execute: (path: string) => Runner;
  listen: (port: number, handler: (r: Request) => Promise<Response>) => Promise<() => void>;
  now: () => number;
  inventory: (failed: boolean) => Inventory;
};
function report(db: Ledger, b: Boundary) {
  let failed = false;
  try {
    db.close();
  } catch {
    failed = true;
  }
  return b.inventory(failed);
}
export function inspect(b: Boundary, alive: (pid: number) => boolean) {
  const raw = b.read();
  const cfg = schema.parse(JSON.parse(raw));
  const verify: Verify = (sql) => {
    const rows = sql.prepare("SELECT config,pid FROM trial LIMIT 2").all();
    check(
      rows.length === 1 && !sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='owner'").get(),
    );
    const { config, pid } = rows[0];
    check(
      config === createHash("sha256").update(raw).digest("hex") &&
        typeof pid === "number" &&
        Number.isSafeInteger(pid) &&
        pid > 0 &&
        pid <= 2147483647 &&
        alive(pid) === false,
    );
    return () => check(alive(pid) === false);
  };
  const db = b.database(() => cfg.registration, verify, raw);
  try {
    verify(db.sql);
    db.tx(() => {
      ensureSubscriptions(db);
      db.sql.exec(
        "UPDATE trial SET stopped=1;UPDATE jobs SET state='held' WHERE state IN ('queued','sending');UPDATE subscriptions SET state='off',box='',revision=revision+1 WHERE state!='off'",
      );
    });
  } catch (e) {
    db.close();
    throw e;
  }
  let reported: Inventory | undefined;
  const finish = () => (reported ??= report(db, b));
  return {
    admin(command: string, _data?: unknown) {
      if (command === "jobs") return db.jobs();
      if (command === "notices") return monitor(db);
      throw Error("denied");
    },
    tick: async () => {},
    stop: finish,
    finish,
    withdraw(confirmed: boolean) {
      check(confirmed === true);
      return finish();
    },
  };
}
export async function launch(b: Boundary) {
  const raw = b.read(),
    cfg = schema.parse(JSON.parse(raw)),
    r = cfg.registration;
  check(
    cfg.orca.port !== cfg.dot.port &&
      cfg.contract.chat === r.conversation &&
      cfg.contract.bot === r.orca.subject &&
      cfg.contract.generation === r.generation &&
      cfg.contract.execution === cfg.orca.destination,
  );
  check(
    r.orca.connection !== r.dot.connection &&
      r.orca.producer !== r.dot.producer &&
      r.orca.subject !== r.dot.subject,
  );
  check(new URL(cfg.dot.destination).protocol === "https:");
  for (const a of [cfg.dot, cfg.orca])
    check(
      a.registration === r.id &&
        a.version === r.scope &&
        a.until <= r.until &&
        a.until > b.now() &&
        a.secretRef === "credentials",
    );
  const rawKeys = b.credentials();
  const keys = z
    .strictObject({ publicKey: z.string(), bearer: z.string().min(32), protection: z.base64() })
    .parse(JSON.parse(rawKeys));
  const publicKey = await importSPKI(keys.publicKey, "ES256");
  const key = Buffer.from(keys.protection, "base64");
  check(key.length === 32);
  const db = b.database(() => r);
  let stopped = false,
    busy = false,
    pending = 0;
  const close: (() => void)[] = [];
  const current = () => {
    try {
      return (
        !stopped &&
        b.now() < Math.min(cfg.orca.until, cfg.dot.until) &&
        raw === b.read() &&
        rawKeys === b.credentials()
      );
    } catch {
      return false;
    }
  };
  try {
    db.sql.exec(
      "CREATE TABLE IF NOT EXISTS budget(side TEXT PRIMARY KEY,n INTEGER); CREATE TABLE IF NOT EXISTS trial(config TEXT PRIMARY KEY,stopped INTEGER,pid INTEGER)",
    );
    const fingerprint = createHash("sha256").update(raw).digest("hex");
    db.tx(() => {
      check(!db.sql.prepare("SELECT 1 FROM trial").get());
      ensureSubscriptions(db);
      db.sql.prepare("INSERT INTO trial VALUES(?,0,?)").run(fingerprint, process.pid);
    });
  } catch (e) {
    key.fill(0);
    db.close();
    throw e;
  }
  const available = (s: Side) =>
    current() &&
    Number(db.sql.prepare("SELECT n FROM budget WHERE side=?").get(s)?.n ?? 0) < cfg[s].max;
  function spend(s: Side) {
    db.tx(() => {
      check(available(s));
      db.sql.prepare("INSERT INTO budget VALUES(?,1) ON CONFLICT(side) DO UPDATE SET n=n+1").run(s);
    });
  }
  const h = new Subscriptions(db, key, cfg.dot.destination, {
    resolve: (host) => {
      check(available("dot"));
      return b.network.resolve(host);
    },
    send: (url, ip, packet, before, signal) => {
      check(available("dot"));
      return b.network.send(
        url,
        ip,
        packet,
        (peer, write) => {
          before(peer);
          spend("dot");
          write?.();
        },
        signal,
      );
    },
  });
  const relay = assemble(
    h,
    () => cfg.contract,
    (args, body) => {
      spend("orca");
      return b.execute(cfg.executable)(args, body);
    },
    available,
    b.formal,
    current,
  );
  function stop() {
    if (stopped) return;
    stopped = true;
    for (const end of close) end();
    db.sql.exec("UPDATE trial SET stopped=1");
    relay.stop();
    key.fill(0);
  }
  async function tick() {
    if (busy || stopped) return;
    busy = true;
    try {
      if (!current()) {
        stop();
        return;
      }
      await relay.tick();
    } catch {
      stop();
    } finally {
      busy = false;
    }
  }
  try {
    monitor(db);
    for (const side of ["orca", "dot"] as const) {
      check(available(side));
      const { host, origin, port } = cfg[side];
      const auth = {
        host,
        origin,
        issuer: cfg.issuer,
        resource: cfg.resource,
        client: cfg.client,
        subject: r.dot.subject,
        bearer: keys.bearer,
        publicKey,
      };
      close.push(
        await b.listen(port, async (req) => {
          pending++;
          try {
            return await relay.http(side, auth, req);
          } catch {
            return new Response(null, { status: 503 });
          } finally {
            pending--;
          }
        }),
      );
    }
  } catch {
    stop();
    db.close();
    throw Error("closed");
  }
  return {
    tick,
    stop,
    admin(command: string, data: unknown) {
      if (command === "stop") return stop();
      if (command === "notices") return monitor(db);
      if (command === "jobs") return db.jobs();
      check(current());
      if (command === "admission") {
        const p = z
          .strictObject({
            trial: ref,
            chat: ref,
            generation: positive,
            actor: ref,
            message_id: ref,
            admission: ref,
            at: positive,
          })
          .parse(data);
        const m = db.find("id=?", p.message_id);
        check(
          m &&
            m.from === "dot" &&
            db.valid(m) &&
            p.trial === r.id &&
            p.generation === r.generation &&
            p.chat === r.conversation &&
            p.actor === r.orca.subject &&
            p.at >= m.created &&
            p.at <= db.now(),
        );
        db.tx(() => {
          check(
            db.sql
              .prepare("UPDATE effects SET admission=? WHERE id=? AND at<=? AND admission IS NULL")
              .run(p.admission, p.message_id, p.at).changes,
          );
          db.record(m, "target_admitted", p.admission, p.at);
        });
        return;
      }
      if (command === "bind") return bind(db, data);
      if (command === "display")
        return observe(
          db,
          z
            .strictObject({
              trial: ref,
              chat: ref,
              actor: ref,
              generation: positive,
              source: ref,
              message_id: ref,
              display: ref,
              at: positive,
            })
            .parse(data),
        );
      if (command === "reconcile") {
        const p = z
          .strictObject({
            task_ref: ref,
            processing_generation: positive,
            stopped: z.literal(true),
            checked: z.literal(true),
          })
          .parse(data);
        return db.reconcile(p.task_ref, p.stopped, p.checked, p.processing_generation);
      }
      throw Error("denied");
    },
    withdraw(confirmed: boolean) {
      check(stopped && confirmed === true && !busy && !pending);
      return report(db, b);
    },
  };
}
