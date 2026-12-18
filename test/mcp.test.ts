import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import { handle } from "../src/mcp.ts";

const { privateKey, publicKey } = await generateKeyPair("ES256");
const auth = {
  publicKey,
  subject: "worker",
  issuer: "https://issuer.invalid",
  resource: "https://service.invalid/mcp",
  client: "fixture",
  bearer: "synthetic",
  host: "service.invalid",
  origin: "https://service.invalid",
};
const token = (extra = {}) =>
  new SignJWT({
    iss: auth.issuer,
    sub: auth.subject,
    aud: auth.resource,
    client_id: auth.client,
    scope: "relay",
    exp: 500,
    ...extra,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
const jwt = await token();
function send(
  side: "orca" | "dot",
  credential: string,
  method = "ping",
  params: unknown = {},
  headers = {},
  id: number | undefined = 1,
) {
  return handle(
    side,
    auth,
    new Request(auth.resource, {
      method: "POST",
      headers: {
        host: auth.host,
        "content-type": "application/json",
        "mcp-protocol-version": "2025-11-25",
        authorization: "Bearer " + credential,
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", method, params, id: id || undefined }),
    }),
    () => 100000,
    () => {
      throw Error();
    },
  );
}
test("T-02 credentials are side specific", async () => {
  assert.equal((await send("orca", jwt)).status, 401);
  assert.equal((await send("dot", auth.bearer)).status, 401);
});
test("T-02 protocol and authorization", async () => {
  for (const c of [
    jwt + "x",
    await token({ exp: 100 }),
    await token({ nbf: 101 }),
    await token({ aud: "other" }),
    await token({ scope: "other" }),
    await token({ client_id: "other" }),
  ]) {
    const denied = await send("dot", c);
    assert.equal(denied.status, 401);
    assert.match(denied.headers.get("www-authenticate") ?? "", /resource_metadata/);
  }
  for (const side of ["dot", "orca"] as const) {
    const key = side === "dot" ? jwt : auth.bearer;
    const rpc = async (method: string, params = {}) =>
      (await send(side, key, method, params)).json();
    const init = (
      await rpc("initialize", {
        protocolVersion: "2025-11-25",
        clientInfo: { name: "example", version: "1" },
        capabilities: {},
      })
    ).result;
    assert.equal(!!init.capabilities.events, side === "dot");
    assert.equal((await send(side, key, "notifications/initialized", {}, {}, 0)).status, 202);
    const tools = (await rpc("tools/list")).result.tools;
    assert.equal(tools.length, 5);
    for (const tool of tools) {
      assert.equal(tool.inputSchema.additionalProperties, false);
      assert.equal(
        tool.annotations.readOnlyHint,
        !["post_message", "claim_task"].includes(tool.name),
      );
    }
    assert.equal((await rpc("unknown")).error.code, -32601);
    assert.equal(
      (await rpc("tools/call", { name: "get_message", arguments: { message_id: 1 } })).error.code,
      -32602,
    );
    for (const h of [{ host: "bad" }, { origin: "bad" }, { "mcp-protocol-version": "bad" }])
      assert.ok((await send(side, key, "ping", {}, h)).status >= 400);
  }
  const meta = await handle(
    "dot",
    auth,
    new Request("https://service.invalid/.well-known/oauth-protected-resource/mcp", {
      headers: { host: auth.host },
    }),
    Date.now,
    () => {},
  );
  assert.equal((await meta.json()).resource, auth.resource);
});

import { prepareDirect } from "../src/trial.ts";
import { directFiles, now } from "./trial.ts";

test("T-08 only daily Dot advertises and accepts a single request reference", async () => {
  for (const profile of ["trial", "daily"]) {
    const trial = prepareDirect(directFiles({ profile }), now);
    const host = auth.host;
    const call = async (method: string, params = {}) =>
      (
        await handle(
          "dot",
          { trial, host, origin: trial.config.origin },
          new Request(auth.resource, {
            method: "POST",
            headers: {
              host,
              "content-type": "application/json",
              "x-relay-forwarder": trial.forwarder,
            },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          }),
          () => now,
          (_name, args) => args,
        )
      ).json();
    const { result } = await call("tools/list");
    assert.equal(result.tools.length, 5);
    assert.equal(JSON.stringify(result.tools).includes("request_ref"), profile === "daily");
    const advertised = JSON.stringify(result.tools);
    for (const term of [
      "estimate_at",
      "YYYY-MM-DDTHH:mm:ss+09:00",
      "structuredContent",
      "2025-03-26",
      "BEGIN",
      "END",
    ])
      assert.equal(advertised.includes(term), profile === "daily", term);
    for (const name of ["get_receipt", "claim_task", "post_message"]) {
      const args = {
        request_ref: "one",
        ...(name === "post_message" ? { kind: "progress", text: "work" } : {}),
      };
      const response = await call("tools/call", { name, arguments: args });
      assert.equal(!!response.result, profile === "daily");
      assert.ok(
        (await call("tools/call", { name, arguments: { ...args, task_ref: "other" } })).error,
      );
    }
  }
});
