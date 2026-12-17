import { existsSync, lstatSync, unlinkSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { check, Ledger } from "./ledger.ts";
import { runner } from "./orca.ts";
import { inspect, launch } from "./runtime.ts";
import { boot, privateRead } from "./start.ts";
import { network } from "./webhook.ts";

export function asRequest(
  req: Pick<import("node:http").IncomingMessage, "headersDistinct" | "url" | "method">,
  bytes: Buffer,
) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headersDistinct)) {
    check(v?.length === 1 && !headers.has(k));
    headers.set(k, v[0]);
  }
  check(req.url?.startsWith("/") && !req.url.startsWith("//") && bytes.length <= 131072);
  return new Request(`http://${[127, 0, 0, 1].join(".")}${req.url}`, {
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
}
async function listen(port: number, handle: (request: Request) => Promise<Response>) {
  const host = [127, 0, 0, 1].join(".");
  const sockets = new Set<import("node:net").Socket>();
  const requests = new WeakMap<Request, import("node:http").ServerResponse>();
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 131072) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      const request = asRequest(req, Buffer.concat(chunks));
      requests.set(request, res);
      const response = await handle(request);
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
    server.close();
    const last = reply && requests.get(reply);
    if (!last) return server.closeAllConnections();
    last.setHeader("connection", "close");
    for (const socket of sockets) if (socket !== last.socket) socket.destroy();
  };
}

export function legacyRemoval(root: string) {
  return removal(
    root,
    ["credentials", "formal.json", ...databaseFiles.slice(1), databaseFiles[0]],
    false,
  );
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
async function main(path: string, offline = false) {
  // Tests only use launch with injected boundaries.
  check(!process.permission || (process.permission.has("net") && process.permission.has("child")));
  const root = dirname(resolve(path));
  check(resolve(path) === join(root, "trial.json"));
  const file = join(root, "ledger.sqlite3"),
    credentials = join(root, "credentials");
  let remove: (() => void) | undefined;
  if (offline) check(existsSync(file));
  const boundary: Parameters<typeof launch>[0] = {
    read: () => privateRead(path),
    credentials: () => privateRead(credentials),
    formal: () => JSON.parse(privateRead(join(root, "formal.json"))),
    database: (current, verify, raw) => {
      process.umask(0o077);
      check(offline === !!verify);
      const db = new Ledger(file, current, Date.now, verify, { raw, exact: false });
      try {
        remove = legacyRemoval(root);
        return db;
      } catch (error) {
        db.close();
        throw error;
      }
    },
    network,
    listen,
    execute: runner,
    now: Date.now,
    withdraw: () => {
      check(remove);
      remove();
    },
  };
  const app = offline
    ? inspect(boundary, (pid) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch (e) {
          return (e as NodeJS.ErrnoException).code !== "ESRCH";
        }
      })
    : await launch(boundary);
  return manage(app);
}
type App = {
  tick: () => Promise<void>;
  stop: () => void;
  admin: (command: string, data: unknown) => unknown;
  withdraw?: (confirmed: boolean) => void;
  stopOnEnd?: boolean;
};
export async function manage(
  app: App,
  input: NodeJS.ReadableStream = process.stdin,
  write = (s: string) => {
    process.stdout.write(s);
  },
) {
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
          app.withdraw(data === true);
          write('{"result":"removed"}\n');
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
  }
}

import { localCli } from "./automation.ts";
import { recover, verifyOwner } from "./drain.ts";
import { mayReply, registration, startB } from "./p0.ts";
import { databaseFiles, preflight, privateFiles, schema } from "./trial.ts";

async function trialMain(args: string[]) {
  check(args.length === 2 && args[1]);
  const files = privateFiles(args[1]),
    root = dirname(resolve(args[1])),
    file = join(root, databaseFiles[0]);
  process.umask(0o077);
  if (args[0] === "--inspect") {
    const raw = files.read("trial.json");
    const config = schema.parse(JSON.parse(raw));
    const names = [
      "forwarder",
      "bot",
      "seal",
      "attach.json",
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
        for (const name of databaseFiles)
          if (initial.get(name)) check(files.identity?.(name) === initial.get(name));
        return () => {
          for (const name of databaseFiles) check(files.identity?.(name) === initial.get(name));
          recheck();
        };
      },
      { raw },
    );
    const admin = recover(
      db,
      raw,
      alive,
      () => {
        check(privateFiles(args[1]).read("trial.json") === raw);
        remove();
      },
      (name) => {
        const id = files.identity?.(name);
        if (!initial.has(name)) return id;
        if (initial.get(name)) check(id === initial.get(name));
        return initial.get(name);
      },
    );
    return manage({
      tick: async () => {},
      stop: admin.stop,
      admin(command, data) {
        if (command === "jobs") return admin.jobs();
        if (command === "notices") return admin.notices();
        if (command === "withdraw") {
          admin.withdraw(data);
          return { result: "removed" };
        }
        throw Error("denied");
      },
    });
  }
  const app = await startB(args, {
    files: () => files,
    listen,
    network,
    now: Date.now,
    mono: () => performance.now(),
    execute: localCli,
    database: (r) => {
      check(files.fresh());
      return new Ledger(file, () => r, Date.now);
    },
  });
  return manage({ ...app, stop: app.close, stopOnEnd: true });
}
function closed(error?: unknown) {
  if (error instanceof Error && error.message === "remaining: inspection copy")
    process.stderr.write("remaining: inspection copy\n");
  else process.stderr.write("check remaining ledger files\n");
  process.stderr.write("closed\n");
  process.exitCode = 1;
}
if (import.meta.main && process.argv[2] === "--enable-b") {
  trialMain(process.argv.slice(2)).catch(closed);
} else if (import.meta.main && process.argv[2] === "--preflight") {
  process.exitCode = preflight(process.argv.slice(2), privateFiles, Date.now());
  if (process.exitCode) process.stderr.write("trial: invalid or incomplete\n");
} else if (import.meta.main && process.argv.length === 4 && process.argv[2] === "--inspect") {
  try {
    if (JSON.parse(privateRead(process.argv[3])).mode === "b")
      trialMain(process.argv.slice(2)).catch(closed);
    else main(process.argv[3], true).catch(closed);
  } catch {
    closed();
  }
} else if (import.meta.main)
  boot(process.argv.slice(2), (path) => {
    main(path).catch(() => {
      process.stderr.write("closed\n");
      process.exitCode = 1;
    });
  });
