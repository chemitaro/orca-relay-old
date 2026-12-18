import { request } from "node:http";
import { check } from "./ledger.ts";
import { versions } from "./mcp.ts";
import { type Files, key, privateFiles, schema } from "./trial.ts";

const limit = 131072;
export const localHost = (port: number) => `${[127, 0, 0, 1].join(".")}:${port}`;
export async function bridge(
  files: Files,
  input: AsyncIterable<Buffer> | Iterable<Buffer>,
  send: (r: Request) => Promise<Response>,
  write: (line: string) => unknown,
  now: () => number,
) {
  try {
    const config = files.read("trial.json"),
      c = schema.parse(JSON.parse(config)),
      bot = key(files.read(c.bot)),
      host = localHost(c.botPort);
    let pending = Buffer.alloc(0),
      version = versions[0];
    for await (const chunk of input) {
      pending = Buffer.concat([pending, chunk]);
      for (let i = pending.indexOf(10); i >= 0; i = pending.indexOf(10)) {
        const valid = () =>
          now() >= c.start &&
          now() < c.end - 600000 &&
          files.read("trial.json") === config &&
          files.read(c.bot) === bot;
        check(i <= limit && valid());
        const body = new TextDecoder("utf-8", { fatal: true }).decode(pending.subarray(0, i));
        pending = pending.subarray(i + 1);
        const msg = JSON.parse(body);
        check(
          msg.jsonrpc === "2.0" &&
            typeof msg.method === "string" &&
            (msg.id === undefined
              ? msg.method === "notifications/initialized"
              : Number.isSafeInteger(msg.id) || typeof msg.id === "string"),
        );
        const res = await send(
          new Request(`http://${host}/mcp`, {
            method: "POST",
            body,
            headers: {
              host,
              authorization: `Bearer ${bot}`,
              "content-type": "application/json",
              "mcp-protocol-version": version,
            },
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          }),
        );
        check(valid() && !res.redirected);
        if (msg.id === undefined) {
          check(res.status === 202);
          continue;
        }
        check(res.status === 200);
        const data = await res.json();
        check(
          valid() &&
            data.jsonrpc === "2.0" &&
            data.id === msg.id &&
            "result" in data !== "error" in data &&
            !JSON.stringify(data).includes(bot),
        );
        if (msg.method === "initialize") {
          version = data.result.protocolVersion;
          check(versions.includes(version));
        }
        await write(`${JSON.stringify(data)}\n`);
      }
      check(pending.length <= limit);
    }
    return pending.length === 0;
  } catch {
    return false;
  }
}

export async function local(r: Request) {
  const body = await r.text();
  return new Promise<Response>((resolve, reject) => {
    const req = request(
      new URL(r.url),
      { method: "POST", agent: false, headers: Object.fromEntries(r.headers), signal: r.signal },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res
          .on("error", reject)
          .on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > limit) res.destroy(Error("oversize"));
            else chunks.push(chunk);
          })
          .on("end", () => {
            if (res.statusCode !== 200 && res.statusCode !== 202) return reject(Error("closed"));
            resolve(new Response(Buffer.concat(chunks), { status: res.statusCode }));
          });
      },
    );
    req.on("error", reject).end(body);
  });
}
if (import.meta.main) {
  try {
    check(process.argv.length === 3);
    check(
      await bridge(
        privateFiles(process.argv[2]),
        process.stdin,
        local,
        (s) => process.stdout.write(s),
        Date.now,
      ),
    );
  } catch {
    process.stderr.write("closed\n");
    process.exitCode = 1;
  }
}
