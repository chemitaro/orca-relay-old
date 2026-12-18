import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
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
import { createConnection, createServer, type Server } from "node:net";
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
export async function adminServer(
  root: string,
  credential: string,
  invoke: (cmd: string, data: unknown) => Promise<unknown>,
  record: RecordEvent,
) {
  const path = join(root, "admin.sock");
  const prior = lstatSync(path, { throwIfNoEntry: false });
  if (prior) {
    check(prior.isSocket() && prior.uid === process.getuid?.());
    unlinkSync(path);
  }
  const server: Server = createServer({ allowHalfOpen: true }, (socket) => {
    socket.on("error", () => socket.destroy());
    socket.once("finish", () => record("admin", "sent"));
    socket.once("close", () => {
      if (!socket.writableFinished) record("admin", "disconnect");
    });
    socket.setTimeout(10000, () => {
      record("admin", "timeout");
      socket.destroy();
    });
    let size = 0;
    const chunks: Buffer[] = [];
    socket.on("data", (chunk) => {
      size += chunk.length;
      if (size > 65536) socket.destroy();
      else chunks.push(Buffer.from(chunk));
    });
    socket.once("end", async () => {
      record("admin", "received");
      try {
        const input = adminRequest(
          new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
          credential,
        );
        const result = await invoke(input.command, input.data);
        socket.end(JSON.stringify(result ?? { result: "ok" }));
      } catch {
        socket.end('{"result":"denied"}');
      }
    });
  });
  server.listen(path);
  await once(server, "listening");
  chmodSync(path, 0o600);
  return () => server.close();
}
export async function adminClient(root: string, raw: string) {
  const request = z
    .strictObject({ command: ref, data: z.unknown().optional() })
    .parse(uniqueJson(raw));
  const socket = createConnection(join(root, "admin.sock"));
  socket.setTimeout(15000, () => socket.destroy(Error("timeout")));
  socket.end(
    JSON.stringify({ ...request, credential: key(privateRead(join(root, "admin"), true)) }),
  );
  const chunks: Buffer[] = [];
  for await (const chunk of socket) chunks.push(chunk);
  return uniqueJson(Buffer.concat(chunks).toString());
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
  const exited = once(child, "exit");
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
