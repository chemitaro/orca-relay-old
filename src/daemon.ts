import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  chmodSync,
  closeSync,
  fsyncSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createConnection, createServer, type Server, type Socket } from "node:net";
import { join } from "node:path";
import { z } from "zod";
import { localHost } from "./bridge.ts";
import { check, opaque } from "./ledger.ts";
import { equal } from "./mcp.ts";
import type { Probe, RecordEvent } from "./observe.ts";
import { privateRead, ref } from "./start.ts";
import { uniqueJson } from "./target.ts";
import { key } from "./trial.ts";

export function validateClient(raw: string, root: string, port: number, health: number) {
  return z
    .strictObject({
      control_plane: z.strictObject({
        tunnel_id: ref,
        api_key: z.literal(`file:${join(root, "client-key")}`),
      }),
      mcp: z.strictObject({
        server_urls: z.tuple([
          z.strictObject({
            channel: z.literal("main"),
            url: z.literal(`http://${localHost(port)}/mcp`),
          }),
        ]),
        extra_headers: z.strictObject({
          "X-Relay-Forwarder": z.literal(`file:${join(root, "forwarder")}`),
        }),
        oauth_discovery: z.literal("disabled"),
      }),
      health: z.strictObject({ listen_addr: z.literal(localHost(health)) }),
    })
    .parse(uniqueJson(raw));
}
const port = z.int().min(1024).max(65535);
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const daemon = z.strictObject({
  client: ref,
  clientHash: ref,
  configHash: ref,
  health: port,
  lock: port,
});
export function daemonFiles(root: string, dot: number, bot: number) {
  const read = (name: string) => privateRead(join(root, name), true);
  const raw = read("daemon.json");
  const d = daemon.parse(uniqueJson(raw));
  check(new Set([dot, bot, d.health, d.lock]).size === 4);
  const config = read("client.json");
  validateClient(config, root, dot, d.health);
  check(
    digest(config) === d.configHash &&
      realpathSync(d.client) === d.client &&
      digest(readFileSync(d.client)) === d.clientHash,
  );
  const secret = lstatSync(join(root, "client-key"), { bigint: true });
  check(
    secret.isFile() &&
      secret.uid === BigInt(process.getuid?.() ?? -1) &&
      secret.nlink === 1n &&
      (secret.mode & 0o7777n) === 0o600n,
  );
  const admin = key(read("admin"));
  check(!["receiver", "forwarder", "seal", "bot"].some((k) => read(k) === admin));
  const identities = [
    "daemon.json",
    "client.json",
    "client-key",
    "admin",
    "trial.json",
    "attach.json",
    "receiver",
    "forwarder",
    "seal",
    "bot",
  ].map((name) => {
    const st = lstatSync(join(root, name), { bigint: true });
    return [st.dev, st.ino, st.birthtimeNs, st.ctimeNs].join("/");
  });
  return { ...d, admin, stamp: digest(JSON.stringify([raw, identities])) };
}
export function controlFile(root: string, stamp: string) {
  const file = join(root, "operation.json");
  function store(allowed: boolean, init = false) {
    const tmp = init ? file : join(root, opaque().toLowerCase() + ".tmp");
    writeFileSync(tmp, JSON.stringify({ stamp, allowed }), {
      flag: "wx",
      mode: 0o600,
      flush: true,
    });
    if (!init) renameSync(tmp, file);
    const dir = openSync(root, "r");
    try {
      fsyncSync(dir);
    } finally {
      closeSync(dir);
    }
  }
  return {
    init: () => store(true, true),
    disable: () => store(false),
    disabled: () => privateRead(file, true) === JSON.stringify({ stamp, allowed: false }),
    allowed: () => privateRead(file, true) === JSON.stringify({ stamp, allowed: true }),
  };
}
export async function exclusive(port: number) {
  const server = createServer((socket) => socket.destroy());
  server.listen({ port, host: [127, 0, 0, 1].join("."), exclusive: true });
  await once(server, "listening");
  return () => server.close();
}
export function adminRequest(raw: string, credential: string) {
  const p = z
    .strictObject({ credential: ref, command: ref, data: z.unknown().optional() })
    .parse(uniqueJson(raw));
  check(equal(p.credential, credential));
  return p;
}
type Invoke = (cmd: string, data: unknown, deadline: number) => Promise<unknown>;
const clock = {
  now: () => Math.floor(performance.now()),
  alarm: (fn: () => void, ms: number) => {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  },
};
export function adminConnection(
  socket: Socket,
  credential: string,
  invoke: Invoke,
  record: RecordEvent,
  time = clock,
) {
  let receiving = true,
    closed = false;
  let until = time.now() + 10000;
  function expire() {
    if (closed) return;
    record("admin", "timeout");
    closed = true;
    socket.destroy();
  }
  let cancel = time.alarm(() => {
    if (receiving) expire();
  }, 10000);
  function live() {
    if (closed || socket.destroyed) return false;
    if (time.now() < until) return true;
    expire();
    return false;
  }
  socket.on("error", () => socket.destroy());
  socket.once("finish", () => {
    if (live()) record("admin", "sent");
    closed = true;
    cancel();
  });
  socket.once("close", () => {
    if (!socket.writableFinished) record("admin", "disconnect");
    closed = true;
    cancel();
  });
  const chunks: Buffer[] = [];
  let size = 0;
  socket.on("data", (chunk) => {
    if (!receiving || !live()) return;
    size += chunk.length;
    if (size > 65536) {
      closed = true;
      socket.destroy();
      return;
    }
    chunks.push(Buffer.from(chunk));
  });
  socket.once("end", async () => {
    if (!live()) return;
    receiving = false;
    cancel();
    record("admin", "received");
    let input: ReturnType<typeof adminRequest>;
    try {
      input = adminRequest(
        new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
        credential,
      );
    } catch {
      if (live()) {
        cancel = time.alarm(expire, until - time.now());
        socket.end('{"result":"denied"}');
      }
      return;
    }
    until = time.now() + 30000;
    cancel = time.alarm(expire, 30000);
    let raw: string;
    try {
      const result = await invoke(input.command, input.data, until);
      raw = JSON.stringify(result ?? { result: "ok" });
    } catch (e) {
      raw = JSON.stringify({
        result:
          e instanceof z.ZodError || (e instanceof Error && e.message === "denied")
            ? "denied"
            : "unknown",
      });
    }
    if (live()) socket.end(raw);
  });
}
export async function adminServer(
  root: string,
  credential: string,
  invoke: Invoke,
  record: RecordEvent,
) {
  const path = join(root, "admin.sock");
  const prior = lstatSync(path, { throwIfNoEntry: false });
  if (prior) {
    check(prior.isSocket() && prior.uid === process.getuid?.());
    unlinkSync(path);
  }
  const server: Server = createServer({ allowHalfOpen: true }, (socket) =>
    adminConnection(socket, credential, invoke, record),
  );
  server.listen(path);
  await once(server, "listening");
  chmodSync(path, 0o600);
  return () => server.close();
}
const phase = z.enum(["active", "drain", "stop"]);
const count = z.int().nonnegative();
const warning = z.strictObject({
  kind: z.enum(["key", "approval", "subscription"]),
  deadline: count,
  lead: count,
});
const receipt = z.strictObject({
  phase: z.literal("stop"),
  delivery: z.enum(["accepted", "held"]),
  held_reason: z.string().nullable(),
  queued: count,
  fetch: count.nullable(),
  question: z.enum(["answered", "unanswered"]).nullable(),
  missing: z.array(z.enum(["target_admitted", "callback_accepted", "fetch", "display"])),
});
function response(command: string, raw: string) {
  const value = uniqueJson(raw);
  if (value && typeof value === "object" && "result" in value) {
    const result =
      command === "attach"
        ? z.enum(["ok", "denied", "idle_closed"])
        : ["arm", "stop", "drain"].includes(command)
          ? z.enum(["ok", "denied"])
          : z.literal("denied");
    return z.strictObject({ result }).parse(value);
  }
  switch (command) {
    case "status":
      return z
        .strictObject({
          phase: z.enum(["active", "drain", "stop", "receipt_only"]),
          ready: z.boolean(),
          attached: z.boolean(),
          business: z.boolean(),
          attaching: z.boolean(),
          attach_result: z.enum([
            "unknown",
            "pending",
            "denied",
            "stopped",
            "succeeded",
            "idle_closed",
          ]),
          subscription: z.enum(["none", "checking", "active", "off"]),
          subscription_until: z.iso.datetime().nullable(),
          reason: z.enum([
            "receipt_only",
            "drain",
            "stop",
            "client",
            "discovery",
            "subscription",
            "attachment",
            "ready",
          ]),
          launches: count,
          retries: count,
          cents: count,
          forecast: count,
          last: count,
          reported: count,
          reads: z.literal(0),
          display_pending: z.boolean(),
          remaining: z.int(),
          tools: z.boolean(),
          events: z.boolean(),
          warnings: z.array(warning),
          key_until: count,
          approval_until: count,
          pending: count,
          challenges: count,
        })
        .refine((row) => (row.subscription === "active") === (row.subscription_until !== null))
        .parse(value);
    case "jobs":
      return z
        .array(
          z.strictObject({
            id: ref,
            state: z.enum(["queued", "sending", "accepted", "held", "unsubscribed"]),
            reason: z.string().nullable(),
          }),
        )
        .parse(value);
    case "notices":
      return z
        .array(
          z.union([
            warning,
            z.strictObject({
              id: ref,
              kind: z.string(),
              due: count,
              detected: count,
              action: z.string(),
              last_kind: z.string(),
              last_at: count,
              missing: z.array(z.string()),
            }),
          ]),
        )
        .parse(value);
    case "usage":
      return phase.parse(value);
    case "reserve":
      return z.strictObject({ reserved: z.literal(true) }).parse(value);
    case "receipt":
      return z
        .union([
          receipt.extend({ callback_accepted: count.nullable() }),
          receipt.extend({ target_admitted: count.nullable(), display: count.nullable() }),
        ])
        .parse(value);
    default:
      throw Error("unknown");
  }
}
export async function adminClient(
  root: string,
  raw: string,
  io = {
    ...clock,
    credential: () => key(privateRead(join(root, "admin"), true)),
    connect: () => createConnection(join(root, "admin.sock")),
  },
) {
  let request: { command: string; data?: unknown }, credential: string, attempt: string | undefined;
  try {
    request = z.strictObject({ command: ref, data: z.unknown().optional() }).parse(uniqueJson(raw));
    if (request.command === "attach") {
      z.strictObject({ saved: z.literal(true) }).parse(request.data);
      attempt = randomBytes(16).toString("hex");
      request.data = { saved: true, attempt };
    }
    credential = io.credential();
  } catch {
    return { result: "denied" };
  }
  const unknown = attempt ? { result: "unknown", attempt } : { result: "unknown" };
  const { command } = request;
  const body = JSON.stringify({ ...request, credential });
  if (Buffer.byteLength(body) > 65536) return { result: "denied" };
  try {
    const until = io.now() + 15000;
    return await new Promise<unknown>((resolve) => {
      const socket = io.connect();
      const chunks: Buffer[] = [];
      let size = 0;
      function fail() {
        resolve(unknown);
        socket.destroy();
      }
      const cancel = io.alarm(fail, Math.max(0, until - io.now()));
      socket.once("error", fail);
      socket.once("close", () => {
        cancel();
        resolve(unknown);
      });
      socket.on("data", (chunk) => {
        size += chunk.length;
        if (size > 65536 || io.now() >= until) fail();
        else chunks.push(Buffer.from(chunk));
      });
      socket.once("end", () => {
        cancel();
        try {
          const out = response(
            command,
            new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
          );
          resolve(io.now() < until ? out : unknown);
        } catch {
          resolve(unknown);
        }
      });
      if (io.now() >= until) fail();
      else socket.end(body);
    });
  } catch {
    return unknown;
  }
}
export async function launchClient(
  root: string,
  d: ReturnType<typeof daemonFiles>,
  record: RecordEvent,
) {
  const child = spawn(
    d.client,
    ["run", "--log.format=json", "--config", join(root, "client.json")],
    {
      shell: false,
      env: {},
      stdio: ["ignore", "pipe", "pipe"],
      cwd: root,
    },
  );
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("error", () => record("poll", "unknown"));
    stream.on(
      "data",
      pollLines((value) => record("poll", value)),
    );
  }
  await once(child, "spawn");
  check(child.pid);
  const exited = once(child, "close");
  const alive = () => child.exitCode === null && child.signalCode === null;
  return {
    pid: child.pid,
    alive,
    ready: async (): Promise<Probe> => {
      try {
        const res = await fetch(`http://${localHost(d.health)}/readyz`, {
          signal: AbortSignal.timeout(1500),
          redirect: "error",
        });
        await res.body?.cancel();
        return res.status === 200 ? "200" : res.status === 503 ? "503" : "other";
      } catch (e) {
        if (e instanceof Error && e.name === "TimeoutError") return "timeout";
        const code = (e as { cause?: NodeJS.ErrnoException })?.cause?.code;
        return code && ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT"].includes(code)
          ? "connect_error"
          : "unknown";
      }
    },
    stop: async () => {
      if (alive()) child.kill("SIGTERM");
      await exited;
    },
  };
}

type Poll = "timeout" | "failure" | "recovered";
export function pollLines(record: (value: Poll) => void) {
  const line = Buffer.alloc(16384);
  let length = 0;
  return (chunk: Buffer) => {
    for (const byte of chunk) {
      if (byte !== 10) {
        if (length < line.length) line[length] = byte;
        if (length <= line.length) length++;
        continue;
      }
      try {
        if (length > line.length) continue;
        const value = uniqueJson(
          new TextDecoder("utf8", { fatal: true }).decode(line.subarray(0, length)),
        );
        if (!value || typeof value !== "object" || !("msg" in value)) continue;
        switch (value.msg) {
          case "poll timed out; backing off":
            record("timeout");
            break;
          case "poll failed; backing off":
            record("failure");
            break;
          case "poller recovered; polling operational":
            record("recovered");
            break;
        }
      } catch {
        /* Ignore malformed lines and keep draining. */
      } finally {
        length = 0;
      }
    }
  };
}
