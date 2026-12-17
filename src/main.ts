import { existsSync, lstatSync, unlinkSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { check, Ledger } from "./ledger.ts";
import { runner } from "./orca.ts";
import { inspect, launch } from "./runtime.ts";
import { boot, privateRead } from "./start.ts";
import { network } from "./webhook.ts";

async function listen(port: number, handle: (request: Request) => Promise<Response>) {
  const host = [127, 0, 0, 1].join(".");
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
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headersDistinct)) {
        check(v?.length === 1);
        headers.set(k, v[0]);
      }
      check(req.url?.startsWith("/") && !req.url.startsWith("//"));
      const response = await handle(
        new Request(`http://${host}${req.url}`, {
          headers,
          method: req.method,
          body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        }),
      );
      res
        .writeHead(response.status, Object.fromEntries(response.headers))
        .end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(400).end();
    }
  });
  await new Promise<void>((ok, fail) => server.once("error", fail).listen(port, host, ok));
  return () => {
    server.close();
    server.closeAllConnections();
  };
}

async function main(path: string, offline = false) {
  // Tests only use launch with injected boundaries.
  check(!process.permission || (process.permission.has("net") && process.permission.has("child")));
  const root = dirname(resolve(path));
  check(resolve(path) === join(root, "trial.json"));
  const file = join(root, "ledger.sqlite3"),
    credentials = join(root, "credentials");
  const files = [file, `${file}-wal`, `${file}-shm`];
  if (offline) check(existsSync(file));
  const boundary: Parameters<typeof launch>[0] = {
    read: () => privateRead(path),
    credentials: () => privateRead(credentials),
    formal: () => JSON.parse(privateRead(join(root, "formal.json"))),
    database: (current) => {
      for (const f of files) {
        try {
          const s = lstatSync(f);
          check(
            s.isFile() && s.nlink === 1 && s.uid === process.getuid?.() && (s.mode & 0o077) === 0,
          );
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        }
      }
      process.umask(0o077);
      return new Ledger(file, current, Date.now);
    },
    network,
    listen,
    execute: runner,
    now: Date.now,
    withdraw: () => {
      for (const f of [credentials, join(root, "formal.json"), ...files]) {
        if (existsSync(f)) unlinkSync(f);
        check(!existsSync(f));
      }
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
  const timer = setInterval(() => void app.tick(), 1000);
  const lines = createInterface({ input: process.stdin, terminal: false });
  function stop() {
    clearInterval(timer);
    app.stop();
    lines.close();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    for await (const line of lines) {
      try {
        const { command, data } = JSON.parse(line);
        if (command === "withdraw") {
          app.withdraw(data === true);
          process.stdout.write('{"result":"removed"}\n');
          break;
        }
        const result = app.admin(command, data);
        process.stdout.write(`${JSON.stringify(result ?? { result: "ok" })}\n`);
      } catch {
        process.stdout.write('{"result":"denied"}\n');
      }
    }
  } finally {
    stop();
  }
}

import { preflight, privateFiles } from "./trial.ts";

if (import.meta.main && process.argv[2] === "--preflight") {
  process.exitCode = preflight(process.argv.slice(2), privateFiles, Date.now());
  if (process.exitCode) process.stderr.write("trial: invalid or incomplete\n");
} else if (import.meta.main && process.argv.length === 4 && process.argv[2] === "--inspect") {
  main(process.argv[3], true).catch(() => {
    process.stderr.write("closed\n");
    process.exitCode = 1;
  });
} else if (import.meta.main)
  boot(process.argv.slice(2), (path) => {
    main(path).catch(() => {
      process.stderr.write("closed\n");
      process.exitCode = 1;
    });
  });
