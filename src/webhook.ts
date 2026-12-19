import { createHmac } from "node:crypto";
export function sign(secret: string, id: string, time: number, body: Buffer) {
  return `v1,${createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(`${id}.${time}.`)
    .update(body)
    .digest("base64")}`;
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { z } from "zod";
import { check, type Ledger, opaque } from "./ledger.ts";
import { equal } from "./mcp.ts";
import { ref } from "./start.ts";
export const name = "orca.message.created";
const condition = z.strictObject({ context_ref: ref });
const endpoint = z.strictObject({ mode: z.literal("webhook"), url: z.string() });
const remove = z.strictObject({ name: z.literal(name), arguments: condition, delivery: endpoint });
const subscribe = remove.extend({
  delivery: endpoint.extend({ secret: z.string() }),
  ttlMs: z.int().positive().nullish(),
  cursor: z.null().optional(),
});
export const events = [
  {
    name,
    description: "New message reference",
    delivery: ["webhook"],
    inputSchema: z.toJSONSchema(condition),
    payloadSchema: z.toJSONSchema(z.strictObject({ message_id: ref })),
  },
];
type Packet = { verification: boolean; body: Buffer; headers: Record<string, string> };
export type Network = {
  resolve: (host: string) => Promise<string[]>;
  send: (
    url: URL,
    ip: string,
    p: Packet,
    before: (peer: string, write?: () => void) => void,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: Buffer }>;
};
export const network: Network = {
  resolve: async (host) => (await lookup(host, { all: true })).map((x) => x.address),
  send: (url, ip, p, before, signal) =>
    new Promise((resolve, reject) => {
      const req = request(
        url,
        {
          method: "POST",
          headers: { ...p.headers, "Content-Length": p.body.length },
          signal,
          agent: false,
          family: 4,
          servername: url.hostname,
          rejectUnauthorized: true,
          lookup: (_h, _o, cb) => cb(null, ip, 4),
        },
        (res) => readResponse(res, p.verification).then(resolve, reject),
      );
      req.on("error", reject).once("socket", (socket) =>
        socket.once("secureConnect", () => {
          try {
            before(socket.remoteAddress ?? "", () => {
              req.end(p.body);
            });
          } catch (error) {
            req.destroy(error instanceof VerificationFailure ? error : Error("denied"));
          }
        }),
      );
    }),
};
function publicAddress(ip: string) {
  const [a, b, c] = ip.split(".").map(Number);
  return (
    isIP(ip) === 4 &&
    a > 0 &&
    a < 224 &&
    ![10, 127].includes(a) &&
    !(a === 100 && b >= 64 && b < 128) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) &&
    !(
      a === 192 &&
      ([0, 168].includes(b) ||
        (b === 88 && c === 99) ||
        (b === 31 && c === 196) ||
        (b === 52 && c === 193) ||
        (b === 175 && c === 48))
    ) &&
    !(a === 198 && ([18, 19].includes(b) || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113)
  );
}
type Data = { url: string; secrets: string[]; rotation: number; verified: number };
class VerificationFailure extends Error {
  constructor(readonlyCode: "timeout" | "unsafe_destination") {
    super(readonlyCode);
    this.reason = readonlyCode;
  }
  reason: "timeout" | "unsafe_destination";
}
export type RenewalChecks = {
  failure: (reason: "timeout" | "unsafe_destination") => void;
  accepted: (row: Row) => void;
  verify: (guard: () => void) => Promise<void>;
  commit: () => void;
  committed: () => void;
};
type Row = {
  id: string;
  revision: number;
  life: string;
  until: number;
  binding: string;
  box: string;
  state: string;
};
type SubscriptionFields = Omit<Row, "state" | "box">;
function associatedData(row: SubscriptionFields, daily: boolean) {
  return Buffer.from(
    JSON.stringify(
      daily ? [row.id, row.revision, row.life, row.until, row.binding] : [row.id, row.revision],
    ),
  );
}
export function openSubscription(
  row: SubscriptionFields & { box: string },
  key: Buffer,
  daily: boolean,
): Data {
  const buf = Buffer.from(row.box, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  cipher.setAAD(associatedData(row, daily));
  cipher.setAuthTag(buf.subarray(-16));
  return JSON.parse(
    Buffer.concat([cipher.update(buf.subarray(12, -16)), cipher.final()]).toString(),
  );
}

export class Subscriptions {
  db: Ledger;
  key: Buffer;
  destination: string;
  net: Network;
  constructor(db: Ledger, key: Buffer, destination: string, net: Network) {
    this.db = db;
    this.key = key;
    this.destination = destination;
    this.net = net;
    ensureEvents(db);
    db.reserve = (m) => {
      if (m.from !== "orca") return;
      const current = this.active();
      if (!current) {
        db.sql.prepare("UPDATE jobs SET state='unsubscribed' WHERE id=?").run(m.message_id);
        return;
      }
      const body = Buffer.from(
        JSON.stringify({
          eventId: opaque(),
          name,
          timestamp: new Date(m.created).toISOString(),
          data: { message_id: m.message_id },
          cursor: null,
        }),
      );
      db.sql
        .prepare("INSERT INTO events(id,life,body,due) VALUES(?,?,?,?)")
        .run(m.message_id, current.life, body, m.created);
    };
    ensureSubscriptions(db);
  }
  row() {
    return this.db.sql.prepare("SELECT * FROM subscriptions").get() as Row | undefined;
  }
  seal(row: Row, data: Data) {
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    cipher.setAAD(associatedData(row, this.db.profile === "daily"));
    return Buffer.concat([
      nonce,
      cipher.update(JSON.stringify(data)),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
  }
  active() {
    const row = this.row(),
      r = this.db.current(),
      now = this.db.now();
    if (row?.state !== "active") return;
    if (!r.active || !r.dot.read || row.binding !== JSON.stringify(r) || now >= row.until) {
      this.disable(row);
      return;
    }
    const data = openSubscription(row, this.key, this.db.profile === "daily");
    if (now >= data.rotation && data.secrets.length > 1) {
      data.secrets.length = 1;
      this.db.sql
        .prepare("UPDATE subscriptions SET box=? WHERE id=? AND revision=?")
        .run(this.seal(row, data), row.id, row.revision);
    }
    return { ...row, ...data };
  }
  disable(row: Row) {
    this.db.sql
      .prepare(
        "UPDATE subscriptions SET revision=revision+1,state='off',box='' WHERE id=? AND revision=?",
      )
      .run(row.id, row.revision);
  }
  identify(p: z.infer<typeof remove>) {
    const r = this.db.current(),
      url = new URL(p.delivery.url);
    check(r.active && r.dot.read && this.db.now() < r.until && p.arguments.context_ref === r.id);
    check(
      url.protocol === "https:" &&
        url.href === p.delivery.url &&
        url.href === this.destination &&
        !url.username &&
        !url.password &&
        !url.hash &&
        !url.href.includes("#") &&
        !isIP(url.hostname) &&
        /^[a-z0-9.-]+$/.test(url.hostname) &&
        !url.hostname.endsWith(".") &&
        !/%|\\/.test(url.pathname),
    );
    return createHash("sha256")
      .update(JSON.stringify([r.tenant, r.dot.connection, r.dot.subject, url.href, name, r.id]))
      .digest("hex");
  }
  unsubscribe(input: unknown) {
    const id = this.identify(remove.parse(input)),
      row = this.row();
    if (row) {
      check(row.id === id);
      this.disable(row);
    }
    return {};
  }
  async send(
    url: string,
    id: string,
    secrets: string[],
    event: string,
    body: Buffer,
    guard: (slot?: symbol) => void,
    verification = false,
    sent = () => {},
  ) {
    check(body.length <= 262144 && url === this.destination);
    const target = new URL(url),
      signal = AbortSignal.timeout(10000),
      start = this.db.now();
    guard();
    const addresses = await Promise.race([
      this.net.resolve(target.hostname),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(new VerificationFailure("timeout"))),
      ),
    ]);
    if (!addresses.length || !addresses.every(publicAddress))
      throw new VerificationFailure("unsafe_destination");
    const time = Math.floor(this.db.now() / 1000);
    const headers = {
      "Content-Type": "application/json",
      "webhook-id": event,
      "webhook-timestamp": String(time),
      "X-MCP-Subscription-Id": id,
      "webhook-signature": secrets.map((s) => sign(s, event, time, body)).join(" "),
    };
    guard();
    const response = await this.net.send(
      target,
      addresses[0],
      { body, headers, verification },
      (peer, write = () => {}) => {
        if (signal.aborted || this.db.now() - start >= 10000)
          throw new VerificationFailure("timeout");
        if (peer !== addresses[0]) throw new VerificationFailure("unsafe_destination");
        guard();
        const startWrite = (slot?: symbol) => {
          if (this instanceof TrialSubscriptions) {
            guard(slot);
            check(!signal.aborted && this.db.now() - start < 10000);
          }
          sent();
          write();
        };
        if (verification) {
          this.onChallenge(event);
          startWrite();
        } else this.charge(startWrite);
      },
      signal,
    );
    // A received refusal must not turn into a retryable timeout.
    if (!verification && response.status >= 300 && response.status < 500) return response;
    if (this.db.now() - start >= 10000 || signal.aborted) throw new VerificationFailure("timeout");
    check(!verification || response.body.length <= 4096);
    return response;
  }
  onChallenge: (event: string) => void = () => {};
  protected charge: (write: (slot?: symbol) => void) => void = (write) => write();
  protected permitted = () => true;
  async subscribe(input: unknown, checks?: RenewalChecks) {
    const p = subscribe.parse(input),
      id = this.identify(p),
      { secret, url } = p.delivery;
    const bytes = Buffer.from(secret.slice(6), "base64");
    check(
      bytes.length >= 24 && bytes.length <= 64 && secret === `whsec_${bytes.toString("base64")}`,
    );
    const r = this.db.current(),
      now = this.db.now();
    const { old, row } = this.db.tx(() => {
      const old = this.active(),
        prior = this.row();
      if (this instanceof TrialSubscriptions) check(prior ? old : !this.expired());
      check(!prior || prior.id === id || prior.state === "off");
      const row: Row = {
        id,
        revision: (prior?.revision ?? 0) + 1,
        life: old?.life ?? opaque(),
        until: Math.min(r.until, now + Math.min(p.ttlMs ?? 3600000, 3600000)),
        binding: JSON.stringify(r),
        state: "checking",
        box: "",
      };
      this.db.sql.exec("DELETE FROM subscriptions");
      this.db.sql
        .prepare("INSERT INTO subscriptions VALUES(?,?,?,?,?,?,?)")
        .run(id, row.revision, row.life, row.until, row.binding, row.box, row.state);
      checks?.accepted(row);
      return { old, row };
    });
    const guard = () => {
      const current = this.row();
      check(
        this.permitted() &&
          (!(this instanceof TrialSubscriptions) ||
            (old ? this.db.now() < old.until : !this.expired())) &&
          current?.revision === row.revision &&
          current.id === id &&
          current.life === row.life &&
          current.until === row.until &&
          current.binding === row.binding &&
          current.box === "" &&
          current.state === "checking" &&
          this.db.now() < row.until &&
          row.binding === JSON.stringify(this.db.current()),
      );
    };
    const same = old?.secrets[0] === secret;
    let verified = old?.verified ?? 0;
    if (!same || now - verified >= 60000) {
      const challenge = opaque();
      const res = await this.send(
        url,
        id,
        [secret],
        opaque(),
        Buffer.from(JSON.stringify({ type: "verification", challenge })),
        guard,
        true,
      );
      check(
        res.status >= 200 &&
          res.status < 300 &&
          equal(challenge, z.string().parse(JSON.parse(res.body.toString()).challenge)),
      );
      verified = this.db.now();
    }
    if (checks) await checks.verify(guard);
    this.db.tx(() => {
      checks?.commit();
      guard();
      const box = this.seal(row, {
        url,
        secrets: same ? old.secrets : old ? [secret, old.secrets[0]] : [secret],
        rotation: same ? old.rotation : verified + 60000,
        verified,
      });
      this.db.sql.prepare("UPDATE subscriptions SET state='active',box=? WHERE id=?").run(box, id);
      checks?.committed();
    });
    return { id, refreshBefore: new Date(row.until).toISOString(), cursor: null, truncated: false };
  }
}

export function readResponse(
  res: import("node:stream").Readable & { statusCode?: number },
  verification = false,
) {
  return new Promise<{ status: number; body: Buffer }>((resolve, reject) => {
    if (!verification || res.statusCode === 410 || res.statusCode === 413) {
      res.on("error", () => {});
      res.destroy();
      resolve({ status: res.statusCode ?? 0, body: Buffer.alloc(0) });
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    res
      .on("error", reject)
      .on("data", (b: Buffer) => {
        size += b.length;
        if (size > 4096) res.destroy(Error("oversize"));
        else chunks.push(b);
      })
      .on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks) }));
  });
}

export function ensureSubscriptions(db: Ledger) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS subscriptions(id TEXT PRIMARY KEY,revision INTEGER,life TEXT,until INTEGER,binding TEXT,box TEXT,state TEXT)",
  );
}
export class TrialSubscriptions extends Subscriptions {
  private deadline = 0;

  constructor(
    db: Ledger,
    key: Buffer,
    net: Network,
    permitted = () => true,
    charge: (write: (slot?: symbol) => void) => void = (write) => write(),
  ) {
    super(db, key, "", net);
    this.permitted = permitted;
    this.charge = charge;
  }
  inspectRenewal() {
    const row = this.row(),
      r = this.db.current();
    check(
      row &&
        row.state === "active" &&
        row.binding === JSON.stringify(r) &&
        this.db.now() < row.until &&
        row.life &&
        Number.isSafeInteger(row.revision) &&
        row.revision > 0 &&
        this.db.sql.prepare("SELECT count(*) AS n FROM subscriptions").get()?.n === 1,
    );
    const data = openSubscription(row, this.key, this.db.profile === "daily");
    check(
      data.url === this.destination &&
        data.verified <= this.db.now() &&
        row.id ===
          this.identify({
            name,
            arguments: { context_ref: r.id },
            delivery: { mode: "webhook", url: data.url },
          }),
    );
    return row;
  }
  rejection(input: unknown) {
    const p = subscribe.safeParse(input).data;
    if (!p) return "input";
    if (p.arguments.context_ref !== this.db.current().id) return "context";
    if (p.delivery.url !== this.destination) return "destination";
    const bytes = Buffer.from(p.delivery.secret.slice(6), "base64");
    if (
      bytes.length < 24 ||
      bytes.length > 64 ||
      p.delivery.secret !== `whsec_${bytes.toString("base64")}`
    )
      return "secret_format";
  }
  arm() {
    check(!this.deadline && !this.row() && this.permitted());
    this.deadline = this.db.now() + 300000;
  }
  expired() {
    const row = this.row();
    return (
      !!this.deadline &&
      (!row || (row.state === "checking" && row.revision === 1)) &&
      this.db.now() >= this.deadline
    );
  }
  override async subscribe(input: unknown, checks?: RenewalChecks) {
    const p = subscribe.parse(input);
    const prior = this.row();
    check(this.permitted() && (prior ? this.active() : this.deadline && !this.expired()));
    const bytes = Buffer.from(p.delivery.secret.slice(6), "base64");
    check(
      bytes.length >= 24 &&
        bytes.length <= 64 &&
        p.delivery.secret === `whsec_${bytes.toString("base64")}`,
    );
    check(p.arguments.context_ref === this.db.current().id);
    if (!prior) this.destination = p.delivery.url;
    try {
      check(!new URL(p.delivery.url).port);
      this.identify(p);
    } catch {
      throw new VerificationFailure("unsafe_destination");
    }
    try {
      return await super.subscribe(p, checks);
    } catch (e) {
      if (e instanceof VerificationFailure) checks?.failure(e.reason);
      const row = this.row();
      if (row?.state === "checking") this.disable(row);
      throw Error(
        e instanceof Error && ["unsafe_destination", "timeout"].includes(e.message)
          ? e.message
          : "challenge_failed",
        { cause: e },
      );
    }
  }
}

export function ensureEvents(db: Ledger) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,life TEXT,body BLOB,n INTEGER DEFAULT 0,due INTEGER); CREATE TABLE IF NOT EXISTS attempts(id TEXT,n INTEGER,at INTEGER,status INTEGER,PRIMARY KEY(id,n));CREATE TABLE IF NOT EXISTS inbox(subscription TEXT,event TEXT,PRIMARY KEY(subscription,event));CREATE TABLE IF NOT EXISTS scans(subscription TEXT PRIMARY KEY,cursor TEXT)",
  );
}
