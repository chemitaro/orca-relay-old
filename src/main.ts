import { lstatSync, readdirSync, realpathSync, unlinkSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { approvalLock } from "./approval.ts";
import { check, Ledger } from "./ledger.ts";
import { runner } from "./orca.ts";
import { disconnected, written } from "./receipt.ts";
import { ResidentExit, RetryAfter, stopResident } from "./resident.ts";
import { type Inventory, inspect, launch } from "./runtime.ts";
import { boot, privateRead } from "./start.ts";
import { network } from "./webhook.ts";

export function asRequest(
  req: Pick<import("node:http").IncomingMessage, "headersDistinct" | "url" | "method">,
  bytes: Buffer,
  port: number,
) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headersDistinct)) {
    check(v?.length === 1 && !headers.has(k));
    headers.set(k, v[0]);
  }
  check(req.url?.startsWith("/") && !req.url.startsWith("//") && bytes.length <= 131072);
  return new Request(`http://${[127, 0, 0, 1].join(".")}:${port}${req.url}`, {
    headers,
    method: req.method,
    body: req.method === "POST" ? new Uint8Array(bytes) : undefined,
  });
}
export async function sendResponse(
  response: Response,
  write: (status: number, headers: Headers, body: Buffer) => void,
) {
  const body = Buffer.from(await response.arrayBuffer());
  if (!mayReply(response)) return write(503, new Headers(), Buffer.alloc(0));
  write(response.status, response.headers, body);
  written(response);
}
export async function receive(
  req: Parameters<typeof asRequest>[0] & AsyncIterable<Buffer>,
  port: number,
  handle: ((request: Request) => Promise<Response>) & {
    accept?: () => (request: Request) => Promise<Response>;
  },
  register: (request: Request) => void,
) {
  const dispatch = handle.accept?.() ?? handle;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 131072) {
      return new Response(null, { status: 413 });
    }
    chunks.push(chunk);
  }
  const request = asRequest(req, Buffer.concat(chunks), port);
  register(request);
  return dispatch(request);
}
async function listen(port: number, handle: (request: Request) => Promise<Response>) {
  const host = [127, 0, 0, 1].join(".");
  const sockets = new Set<import("node:net").Socket>();
  const requests = new WeakMap<Request, import("node:http").ServerResponse>();
  const server = createServer(async (req, res) => {
    try {
      const response = await receive(req, port, handle, (request) => {
        requests.set(request, res);
        res.once("close", () => disconnected(request));
      });
      await sendResponse(response, (status, headers, body) =>
        res.writeHead(status, Object.fromEntries(headers)).end(body),
      );
    } catch {
      res.writeHead(400).end();
    }
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  await new Promise<void>((ok, fail) => server.once("error", fail).listen(port, host, ok));
  return (reply?: Request) => {
    const closed = new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    const last = reply && requests.get(reply);
    if (!last) {
      server.closeAllConnections();
      return closed;
    }
    last.setHeader("connection", "close");
    for (const socket of sockets) if (socket !== last.socket) socket.destroy();
    return closed;
  };
}

const known = new Set(["trial.json", "credentials", "formal.json", ...databaseFiles]);
function safeRoot(root: string) {
  const stat = lstatSync(root);
  check(
    stat.isDirectory() &&
      realpathSync(root) === resolve(root) &&
      stat.uid === process.getuid?.() &&
      (stat.mode & 0o077) === 0,
  );
}
function safeFile(name: string | Buffer) {
  const stat = lstatSync(name, { throwIfNoEntry: false });
  return (
    stat?.isFile() &&
    stat.nlink === 1 &&
    stat.uid === process.getuid?.() &&
    (stat.mode & 0o077) === 0
  );
}
export function inventory(root: string, failed = false): Inventory {
  const result: Inventory = { result: failed ? "incomplete" : "manual", remaining: [] };
  try {
    safeRoot(root);
    for (const name of readdirSync(root, { encoding: "buffer" }).sort(Buffer.compare)) {
      const path = name
        .toString("latin1")
        .replace(/[^a-zA-Z0-9._-]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"));
      let verified = false;
      try {
        const safe = safeFile(Buffer.concat([Buffer.from(root + "/"), name]));
        if (safe === undefined) result.result = "incomplete";
        verified = !!safe && known.has(path) && !failed;
      } catch {
        result.result = "incomplete";
      }
      result.remaining.push({ path, reason: verified ? "manual_only" : "unverified" });
    }
  } catch {
    result.result = "incomplete";
  }
  return result;
}

export function removal(root: string, names: string[], exact = true) {
  function identity(name: string) {
    const s = lstatSync(join(root, name), { bigint: true, throwIfNoEntry: false });
    if (!s) return;
    check(s.isFile() && s.nlink === 1n && Number(s.uid) === process.getuid?.());
    check(exact ? (s.mode & 0o7777n) === 0o600n : (s.mode & 0o077n) === 0n);
    return [s.dev, s.ino, s.birthtimeNs].join("/");
  }
  const original = new Map(names.map((name) => [name, identity(name)]));
  function present(name: string) {
    const current = identity(name);
    if (!current) return false;
    check(current === original.get(name));
    return true;
  }
  return () => {
    for (const name of names) present(name);
    for (const name of names) {
      if (!present(name)) continue;
      try {
        unlinkSync(join(root, name));
        check(!identity(name));
      } catch {
        process.stderr.write(`remaining: ${name} and subsequent files\n`);
        throw Error("denied");
      }
    }
  };
}
export function legacyFiles(root: string, now: () => number) {
  const file = join(root, "ledger.sqlite3");
  const files: Pick<
    Parameters<typeof launch>[0],
    "read" | "credentials" | "formal" | "database" | "inventory"
  > = {
    read: () => privateRead(join(root, "trial.json")),
    credentials: () => privateRead(join(root, "credentials")),
    formal: () => JSON.parse(privateRead(join(root, "formal.json"))),
    database(current, verify, raw) {
      safeRoot(root);
      for (const name of ["credentials", "formal.json"])
        check(safeFile(join(root, name)) !== false);
      return new Ledger(file, current, now, verify, { raw, exact: false });
    },
    inventory: (failed) => inventory(root, failed),
  };
  return files;
}
function stderrReport(result: Inventory) {
  process.stderr.write(JSON.stringify(result) + "\n");
}
export async function legacySession(
  root: string,
  boundary: Parameters<typeof launch>[0],
  alive?: (pid: number) => boolean,
  error = stderrReport,
) {
  try {
    return alive ? inspect(boundary, alive) : await launch(boundary);
  } catch (cause) {
    error(inventory(root, true));
    throw cause;
  }
}
async function main(path: string, offline = false) {
  check(!process.permission || (process.permission.has("net") && process.permission.has("child")));
  const root = dirname(resolve(path));
  if (resolve(path) !== join(root, "trial.json")) {
    stderrReport({ result: "incomplete", remaining: [] });
    throw Error("denied");
  }
  process.umask(0o077);
  const app = await legacySession(
    root,
    {
      ...legacyFiles(root, Date.now),
      network,
      listen,
      execute: runner,
      now: Date.now,
    },
    offline
      ? (pid) => {
          try {
            process.kill(pid, 0);
            return true;
          } catch (e) {
            return (e as NodeJS.ErrnoException).code !== "ESRCH";
          }
        }
      : undefined,
  );
  return manage(app);
}
type App = {
  tick: () => Promise<void>;
  stop: () => void;
  admin: (command: string, data: unknown) => unknown;
  withdraw?: (confirmed: boolean) => Inventory;
  finish?: () => Inventory;
  stopOnEnd?: boolean;
};
export async function manage(
  app: App,
  input: NodeJS.ReadableStream = process.stdin,
  write = (s: string) => {
    process.stdout.write(s);
  },
  error = stderrReport,
) {
  let reported = false;
  const timer = setInterval(() => void app.tick().catch(stop), 1000);
  const lines = createInterface({ input, terminal: false });
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    app.stop();
    lines.close();
  }
  if (app.stopOnEnd) input.once("end", stop);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    for await (const line of lines) {
      if (stopped) break;
      try {
        const { command, data } = JSON.parse(line);
        if (command === "withdraw" && app.withdraw) {
          const result = app.withdraw(data === true);
          write(JSON.stringify(result) + "\n");
          reported = true;
          break;
        }
        const result = await app.admin(command, data);
        write(`${JSON.stringify(result ?? { result: "ok" })}\n`);
        if ((command === "stop" && !app.withdraw) || command === "withdraw") break;
      } catch {
        write('{"result":"denied"}\n');
      }
    }
  } finally {
    input.off("end", stop);
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    stop();
    if (!reported && app.finish) error(app.finish());
  }
}

import { localCli } from "./automation.ts";
import { CapabilityFailure, checkCapabilities } from "./capabilities.ts";
import {
  adminClient,
  adminServer,
  controlFile,
  daemonFiles,
  exclusive,
  launchClient,
} from "./daemon.ts";
import { startDirect } from "./direct.ts";
import { managementFiles, recover, verifyOwner } from "./drain.ts";
import { mayReply, registration } from "./p0.ts";
import { uniqueJson } from "./target.ts";
import {
  databaseFiles,
  directSchema,
  inspectionSchema,
  preflight,
  prepareDirect,
  privateFiles,
} from "./trial.ts";

function processAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function scheduleResident(tick: () => void, signal: () => void) {
  const timer = setInterval(tick, 1000);
  process.once("SIGINT", signal);
  process.once("SIGTERM", signal);
  return () => {
    clearInterval(timer);
    process.off("SIGINT", signal);
    process.off("SIGTERM", signal);
  };
}

export async function serveResident(
  app: NonNullable<Awaited<ReturnType<typeof startDirect>>>,
  bind: () => Promise<() => void>,
  schedule = scheduleResident,
) {
  let automatic = false;
  let result: Awaited<ReturnType<typeof app.close>>;
  try {
    const end = await bind();
    try {
      automatic = await new Promise<boolean>((resolve, reject) => {
        const finish = (automatic = false) => {
          cancel();
          resolve(automatic);
        };
        const cancel = schedule(
          () => {
            void app.tick().then(
              () => {
                if (app.closed()) finish(true);
              },
              (error) => {
                reject(error);
                finish();
              },
            );
          },
          () => finish(),
        );
      });
    } finally {
      end();
    }
  } finally {
    result = await app.close();
  }
  if (automatic && (result === "temporary" || result === "idle_closed"))
    throw new ResidentExit(result);
  if (result === "unknown") throw Error("unknown");
}

async function trialMain(args: string[]) {
  check(args.length === 2 && args[1]);
  const files = privateFiles(args[1]),
    root = dirname(resolve(args[1])),
    file = join(root, databaseFiles[0]);
  process.umask(0o077);
  if (args[0] === "--inspect") {
    const raw = files.read("trial.json");
    const config = inspectionSchema.parse(uniqueJson(raw));
    const approval =
      "profile" in config && config.profile === "daily" ? approvalLock(config.approval) : undefined;
    try {
      approval?.inspect(root);
      const names = [
        "forwarder",
        "bot",
        "seal",
        "attach.json",
        ...("profile" in config
          ? ["receiver", ...(config.profile === "daily" ? managementFiles : [])]
          : []),
        ...databaseFiles.slice(1),
        databaseFiles[0],
      ];
      const remove = removal(root, names);
      const initial = new Map(databaseFiles.map((name) => [name, files.identity?.(name)]));
      check(initial.get(databaseFiles[0]));
      const alive = (pid: number) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch (e) {
          return (e as NodeJS.ErrnoException).code !== "ESRCH";
        }
      };
      const db = new Ledger(
        file,
        () => registration(config),
        Date.now,
        (sql) => {
          const recheck = verifyOwner(sql, raw, alive, (name) => initial.get(name));
          if ("profile" in config && config.profile === "daily") {
            const row = sql.prepare("SELECT child FROM resident WHERE singleton=1").get();
            check(
              row &&
                (row.child === null ||
                  (typeof row.child === "number" && row.child > 0 && !alive(row.child))),
            );
          }
          for (const name of databaseFiles)
            if (initial.get(name)) check(files.identity?.(name) === initial.get(name));
          return () => {
            for (const name of databaseFiles) check(files.identity?.(name) === initial.get(name));
            recheck();
          };
        },
        { raw },
        "profile" in config ? config.profile : undefined,
      );
      const admin = recover(
        db,
        raw,
        alive,
        () => {
          check(privateFiles(args[1]).read("trial.json") === raw);
          check(
            !("profile" in config) ||
              !lstatSync(join(root, "pending.json"), { throwIfNoEntry: false }),
          );
          if (approval) approval.withdraw(root, alive, Date.now(), remove);
          else remove();
        },
        (name) => {
          const id = files.identity?.(name);
          if (!initial.has(name)) return id;
          if (initial.get(name)) check(id === initial.get(name));
          return initial.get(name);
        },
      );
      return await manage({
        tick: async () => {},
        stop: admin.stop,
        admin(command, data) {
          if (command === "receipt") {
            check(files.read("trial.json") === raw);
            return admin.receipt(data);
          }
          if (command === "jobs") return admin.jobs();
          if (command === "notices") return admin.notices();
          if (command === "withdraw") {
            admin.withdraw(data);
            return { result: "removed" };
          }
          throw Error("denied");
        },
      });
    } finally {
      approval?.close();
    }
  }
  const mode = args[0];
  const c = directSchema.parse(uniqueJson(files.read("trial.json")));
  if (mode === "--admin-b") {
    check(c.profile === "daily");
    const lines = createInterface({ input: process.stdin, terminal: false });
    for await (const line of lines) {
      try {
        const result = await adminClient(root, line);
        process.stdout.write(JSON.stringify(result) + "\n");
      } catch {
        process.stdout.write('{"result":"unknown"}\n');
      }
    }
    return;
  }
  if (mode === "--stop-b") {
    check(c.profile === "daily");
    const approval = approvalLock(c.approval);
    try {
      const daemon = () => daemonFiles(root, c.dotPort, c.botPort);
      const d = daemon();
      const release = await exclusive(d.lock);
      try {
        const control = controlFile(root, d.stamp);
        const result = stopResident(
          file,
          c,
          files,
          {
            approval,
            allowed: () => daemon().stamp === d.stamp && control.allowed(),
            disabled: () => {
              check(daemon().stamp === d.stamp);
              return control.disabled();
            },
            disable: control.disable,
          },
          processAlive,
          Date.now,
        );
        process.stdout.write(JSON.stringify({ result }) + "\n");
      } finally {
        release();
      }
    } finally {
      approval.close();
    }
    return;
  }
  const execute = localCli(c.executable);
  if (mode === "--check-b") {
    const initial = prepareDirect(files, Date.now());
    const report = await checkCapabilities(
      initial.mapping,
      execute,
      () => JSON.stringify(initial) === JSON.stringify(prepareDirect(files, Date.now())),
    );
    process.stdout.write(JSON.stringify(report) + "\n");
    return;
  }
  const base = {
    files,
    file,
    now: Date.now,
    mono: () => Math.floor(performance.now()),
    execute,
    network,
    listen,
  };
  if (mode === "--enable-b") {
    const app = await startDirect(mode, base);
    check(app);
    return manage({
      tick: app.tick,
      admin: app.admin,
      stop: () => {
        void app.close();
      },
      stopOnEnd: true,
    });
  }
  check(c.profile === "daily" && (mode === "--serve-b" || mode === "--init-b"));
  const approval = approvalLock(c.approval);
  try {
    const daemon = () => daemonFiles(root, c.dotPort, c.botPort);
    const d = daemon(),
      control = controlFile(root, d.stamp);
    const release = await exclusive(d.lock);
    try {
      const app = await startDirect(mode, {
        ...base,
        alive: processAlive,
        control: {
          ...control,
          approval,
          resources: files.identity,
          allowed: () => {
            approval.verify();
            return control.allowed() && daemon().stamp === d.stamp;
          },
        },
        launch: (record) => {
          check(control.allowed() && daemon().stamp === d.stamp);
          return launchClient(root, d, record);
        },
      });
      if (app) await serveResident(app, () => adminServer(root, d.admin, app.admin, app.record));
    } finally {
      release();
    }
  } finally {
    approval.close();
  }
}
export async function residentRun(
  run: () => Promise<unknown>,
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
) {
  for (;;) {
    try {
      await run();
      return { result: "stopped", code: 0 };
    } catch (error) {
      if (error instanceof RetryAfter) {
        await wait(error.delay);
        continue;
      }
      const result =
        error instanceof ResidentExit
          ? error.result
          : error instanceof CapabilityFailure
            ? "denied"
            : "unknown";
      return { result, code: result === "temporary" || result === "idle_closed" ? 1 : 0 };
    }
  }
}
function closed(error?: unknown) {
  if (process.argv[2] === "--check-b") {
    const report =
      error instanceof CapabilityFailure ? error.report : { check: "preflight", reason: "invalid" };
    process.stderr.write(JSON.stringify(report) + "\n");
    process.exitCode = 1;
    return;
  }
  if (error instanceof Error && error.message === "remaining: inspection copy")
    process.stderr.write("remaining: inspection copy\n");
  else process.stderr.write("check remaining ledger files\n");
  process.stderr.write("closed\n");
  process.exitCode = 1;
}
if (
  import.meta.main &&
  ["--enable-b", "--check-b", "--init-b", "--serve-b", "--stop-b", "--admin-b"].includes(
    process.argv[2],
  )
) {
  if (process.argv[2] === "--serve-b") {
    const { result, code } = await residentRun(() => trialMain(process.argv.slice(2)));
    process.exitCode = code;
    process.stderr.write(`${result}\n`);
  } else trialMain(process.argv.slice(2)).catch(closed);
} else if (import.meta.main && process.argv[2] === "--preflight") {
  process.exitCode = preflight(process.argv.slice(2), privateFiles, Date.now());
  if (process.exitCode) process.stderr.write("trial: invalid or incomplete\n");
} else if (import.meta.main && process.argv.length === 4 && process.argv[2] === "--inspect") {
  try {
    if (JSON.parse(privateRead(process.argv[3])).mode === "b")
      trialMain(process.argv.slice(2)).catch(closed);
    else main(process.argv[3], true).catch(closed);
  } catch {
    stderrReport({ result: "incomplete", remaining: [] });
    closed();
  }
} else if (import.meta.main)
  boot(process.argv.slice(2), (path) => {
    main(path).catch(() => {
      process.stderr.write("closed\n");
      process.exitCode = 1;
    });
  });
