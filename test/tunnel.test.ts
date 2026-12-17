import assert from "node:assert/strict";
import test from "node:test";
import { handle, type Side } from "../src/mcp.ts";
import { prepare } from "../src/trial.ts";
import { files, now } from "./trial.ts";

const trial = prepare(files(), now);
const host = "test.invalid";
const auth = { trial, host, origin: trial.config.origin };
function send(
  method: string,
  params: unknown = {},
  headers: Record<string, string> = {},
  side: Side = "dot",
  id: number | undefined = 1,
) {
  return handle(
    side,
    auth,
    new Request(`https://${host}/mcp`, {
      method: "POST",
      headers: {
        host,
        "content-type": "application/json",
        ...(side === "dot"
          ? { "x-relay-forwarder": trial.forwarder }
          : { authorization: `Bearer ${trial.bot}` }),
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method,
        params,
        id: method.startsWith("notifications/") ? undefined : id,
      }),
    }),
    () => now,
    () => ({}),
  );
}
test("T-03 exclusive tunnel and Bot reject mixed credentials", async () => {
  assert.equal((await send("ping")).status, 200);
  for (const headers of [
    { authorization: "Bearer other" },
    { "x-relay-forwarder": trial.bot },
    { "x-relay-forwarder": "" },
    { "x-relay-forwarder": `${trial.forwarder}, ${trial.forwarder}` },
    { host: "other.invalid" },
    { origin: "null" },
  ])
    assert.ok((await send("ping", {}, Object.fromEntries(Object.entries(headers)))).status >= 400);
  assert.equal((await send("ping", {}, {}, "orca")).status, 200);
  assert.equal(
    (await send("ping", {}, { "x-relay-forwarder": trial.forwarder }, "orca")).status,
    401,
  );
});
test("T-03 negotiation, discovery and metadata never grant business access", async () => {
  for (const version of ["2025-11-25", "2025-06-18", "2025-03-26", "unknown"]) {
    const init = await (
      await send("initialize", {
        clientInfo: { name: "test", version: "1", title: "Example" },
        protocolVersion: version,
        capabilities: {},
        _meta: { role: "admin" },
      })
    ).json();
    assert.equal(init.result?.protocolVersion, version === "unknown" ? "2025-11-25" : version);
    assert.equal(
      (await send("ping", {}, { "mcp-protocol-version": version })).status,
      version === "unknown" ? 400 : 200,
    );
  }
  assert.equal((await send("notifications/initialized")).status, 202);
  const list = await (await send("tools/list", { cursor: null, _meta: {} })).json();
  assert.deepEqual(
    list.result.tools.map(
      (v: { annotations: { readOnlyHint: boolean } }) => v.annotations.readOnlyHint,
    ),
    [false, true, true, true, false],
  );
  for (const [method, params] of [
    ["admin", {}],
    ["tools/call", { name: "get_message", arguments: { message_id: "id", extra: true } }],
    ["events/list", {}],
  ] as const)
    assert.ok((await (await send(method, params, {}, "orca")).json()).error);
});
