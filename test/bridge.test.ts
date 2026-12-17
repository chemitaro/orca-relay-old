import assert from "node:assert/strict";
import test from "node:test";
import { bridge } from "../src/bridge.ts";
import { files, now } from "./trial.ts";

const line = (id?: number) =>
  JSON.stringify({ jsonrpc: "2.0", id, method: id ? "ping" : "notifications/initialized" });
const reply = (id: number) => Response.json({ jsonrpc: "2.0", id, result: {} });
test("T-04 split input, serial notification and matching replies", async () => {
  const bytes = Buffer.from([line(1), line(), line(2), ""].join("\n"));
  const out: string[] = [];
  const calls: number[] = [];
  assert.ok(
    await bridge(
      files(),
      [bytes.subarray(0, 5), bytes.subarray(5)],
      async (r: Request) => {
        const { id } = await r.json();
        calls.push(id);
        return id ? reply(id) : new Response(null, { status: 202 });
      },
      (s: string) => out.push(s),
      () => now,
    ),
  );
  assert.deepEqual(calls, [1, undefined, 2]);
  assert.deepEqual(
    out.map((s) => JSON.parse(s).id),
    [1, 2],
  );
});
test("T-04 closed on oversized, malformed, expired, redirect, secret or mismatched response", async () => {
  const f = files();
  for (const [body, res, time] of [
    [line(1), reply(2), now],
    [line(1), new Response(null, { status: 302 }), now],
    [line(1), reply(1), now + 10800000],
    [line(1).padEnd(131073), reply(1), now],
    ["{}", reply(1), now],
    [line(1), Response.json({ id: 1, jsonrpc: "2.0", result: f.read("bot") }), now],
  ] as const) {
    const out: string[] = [];
    assert.equal(
      await bridge(
        f,
        [Buffer.from(`${body}\n`)],
        async () => res,
        (s) => out.push(s),
        () => time,
      ),
      false,
    );
    assert.deepEqual(out, []);
  }
  assert.ok(
    await bridge(
      f,
      [Buffer.from(`${line(1).padEnd(131072)}\n`)],
      async () => reply(1),
      () => {},
      () => now,
    ),
  );
});

test("T-19 a closed Bot port terminates forwarding without replay", async () => {
  const seen: number[] = [];
  const output: string[] = [];
  assert.equal(
    await bridge(
      files(),
      [Buffer.from([line(1), line(2), line(3), ""].join("\n"))],
      async (r) => {
        const { id } = await r.json();
        seen.push(id);
        if (id === 2) throw Error("closed");
        return reply(id);
      },
      (s) => output.push(s),
      () => now,
    ),
    false,
  );
  assert.deepEqual(seen, [1, 2]);
  assert.equal(output.length, 1);
});
