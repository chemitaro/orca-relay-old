import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import type { Side } from "../src/mcp.ts";
import { observe } from "../src/orca.ts";
import { assemble } from "../src/service.ts";
import { contract } from "./contract.ts";
import { fixture, msg } from "./fixture.ts";
import { hooks, sub } from "./hooks.ts";

test("T-11 shutdown isolates pending work", (t) => {
  const { db, open } = fixture(t);
  const { h } = hooks(db);
  db.post("orca", msg);
  db.post("dot", msg);
  db.sql.exec("UPDATE jobs SET state='sending' WHERE rowid=1");
  const relay = assemble(
    h,
    () => contract,
    async () => {
      throw Error();
    },
    () => true,
  );
  relay.stop();
  assert.deepEqual(
    open()
      .jobs()
      .map((j) => j.state),
    ["held", "held"],
  );
});
test("T-11 authenticated round trip", async (t) => {
  const { db, config, clock } = fixture(t);
  const { h, calls } = hooks(db);
  const actions: string[][] = [];
  const relay = assemble(
    h,
    () => contract,
    async (args) => {
      actions.push(args);
      return "admitted";
    },
    () => true,
  );
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const a = {
    publicKey,
    subject: config.dot.subject,
    issuer: "https://issuer.invalid",
    resource: "https://service.invalid/mcp",
    client: "fixture",
    bearer: "synthetic",
    host: "service.invalid",
    origin: "https://service.invalid",
  };
  const jwt = await new SignJWT({
    iss: a.issuer,
    sub: a.subject,
    aud: a.resource,
    client_id: a.client,
    scope: "relay",
    exp: 500,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
  async function call(side: Side, name: string, args: unknown) {
    clock.ms += 100;
    const event = name.startsWith("events/");
    const response = await relay.http(
      side,
      a,
      new Request(a.resource, {
        method: "POST",
        headers: {
          host: a.host,
          "content-type": "application/json",
          "mcp-protocol-version": "2025-11-25",
          authorization: `Bearer ${side === "dot" ? jwt : a.bearer}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: event ? name : "tools/call",
          params: event ? args : { name, arguments: args },
        }),
      }),
    );
    const { result } = await response.json();
    assert.ok(result && !result.isError);
    return event ? result : JSON.parse(result.content[0].text);
  }
  await call("dot", "events/subscribe", sub());
  const request = await call("orca", "post_message", { ...msg, kind: "request" });
  await relay.tick();
  assert.equal(calls.length, 2);
  const { task_ref, message_id } = request;
  const req = await call("dot", "get_message", { message_id });
  const claim = { task_ref, message_id, processing_generation: 1 };
  const { claim_ref } = await call("dot", "claim_task", claim);
  const work = {
    ...msg,
    task_ref,
    claim_ref,
    processing_generation: 1,
    reply_ref: req.reply_via.reply_ref,
  };
  await call("dot", "post_message", { ...work, kind: "progress" });
  const q = await call("dot", "post_message", { ...work, kind: "question", client_msg_id: "q" });
  await relay.tick();
  const question = await call("orca", "get_message", { message_id: q.message_id });
  await call("orca", "post_message", { ...msg, client_msg_id: "note", task_ref });
  const answer = await call("orca", "post_message", {
    ...msg,
    client_msg_id: "answer",
    kind: "answer",
    task_ref,
    reply_ref: question.reply_via.reply_ref,
  });
  assert.equal(answer.in_reply_to, q.message_id);
  await relay.tick();
  await call("dot", "get_message", { message_id: answer.message_id });
  assert.equal((await call("dot", "claim_task", claim)).state, "started");
  const result = await call("dot", "post_message", {
    ...work,
    kind: "result",
    client_msg_id: "result",
    scope_ref: config.scope,
  });
  assert.equal(result.in_reply_to, message_id);
  await relay.tick();
  assert.equal(actions.length, 3);
  assert.equal(calls.length, 4);
  clock.ms += 100;
  observe(db, {
    trial: config.id,
    chat: config.conversation,
    actor: config.orca.subject,
    generation: 1,
    source: "dot",
    message_id: result.message_id,
    at: clock.ms,
    display: "record",
  });
  const receipt = await call("dot", "get_receipt", { message_id: result.message_id });
  assert.equal(receipt.task.state, "completed");
  assert.equal(receipt.target_observed, receipt.display);
  assert.ok(receipt.display > receipt.queued);
  relay.stop();
  assert.equal(h.active(), undefined);
  assert.equal((await relay.http("dot", a, new Request(a.resource))).status, 503);
});

import { exportSPKI } from "jose";
import { launch } from "../src/runtime.ts";
import { url } from "./hooks.ts";

test("T-11 explicit trial, revocation, shutdown and withdrawal", async (t) => {
  const { db, config } = fixture(t);
  const { net } = hooks(db);
  const { publicKey } = await generateKeyPair("ES256");
  const material = JSON.stringify({
    publicKey: await exportSPKI(publicKey),
    bearer: "synthetic".repeat(5),
    protection: Buffer.alloc(32, 1).toString("base64"),
  });
  const endpoint = { host: "relay.invalid", origin: "https://relay.invalid", port: 8100 };
  const approval = {
    registration: config.id,
    approved: true,
    until: config.until,
    max: 5,
    secretRef: "credentials",
    version: config.scope,
  };
  const settings = {
    registration: config,
    owner: "owner",
    workspace: "work",
    contract,
    executable: "/synthetic",
    issuer: "https://issuer.invalid",
    resource: "https://relay.invalid/mcp",
    client: "fixture",
    orca: { ...endpoint, ...approval, destination: contract.execution },
    dot: { ...endpoint, ...approval, port: 8101, destination: url },
  };
  let opened = 0,
    closed = 0,
    secrets = 0,
    removed = 0;
  const boundary = {
    read: () => JSON.stringify(settings),
    credentials: () => {
      secrets++;
      return material;
    },
    database: () => db,
    network: net,
    execute: () => async () => {
      throw Error("private");
    },
    listen: async () => {
      opened++;
      return () => {
        closed++;
      };
    },
    withdraw: () => {
      removed++;
    },
    now: db.now,
  };
  settings.orca.approved = false;
  await assert.rejects(launch(boundary));
  assert.equal(secrets, 0);
  settings.orca.approved = true;
  const runtime = await launch(boundary);
  assert.equal(opened, 2);
  settings.dot.approved = false;
  await runtime.tick();
  assert.equal(closed, 2);
  runtime.withdraw(true);
  assert.equal(removed, 1);
});
test("T-11 revoked before write and unbound answer stay isolated", async (t) => {
  const { db, config } = fixture(t);
  const { h, net, calls } = hooks(db);
  await h.subscribe(sub());
  const q = db.post("orca", { ...msg, kind: "question" });
  const reply_ref = db.get("dot", q.message_id).reply_via?.reply_ref;
  const answer = db.post("dot", { ...msg, kind: "answer", reply_ref });
  let effects = 0;
  const relay = assemble(
    h,
    () => contract,
    async () => {
      effects++;
      throw Error("sensitive");
    },
    () => true,
  );
  net.send = async (_url, ip, p, before) => {
    config.active = false;
    before(ip);
    calls.push(p);
    throw Error("sensitive");
  };
  await relay.tick();
  assert.equal(calls.length, 1);
  assert.equal(effects, 0);
  assert.equal(db.jobs().find((j) => j.id === answer.message_id)?.state, "held");
  assert.ok(!JSON.stringify(db.jobs()).includes("sensitive"));
});
test("T-11 revocation while authenticating prevents even discovery", async (t) => {
  const { db, config } = fixture(t);
  const { h } = hooks(db);
  const relay = assemble(
    h,
    () => contract,
    async () => "",
    () => true,
  );
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const a = {
    publicKey,
    subject: "parent",
    issuer: "https://issuer.invalid",
    resource: "https://service.invalid/mcp",
    client: "fixture",
    bearer: "synthetic",
    host: "service.invalid",
    origin: "https://service.invalid",
  };
  const jwt = await new SignJWT({
    iss: a.issuer,
    sub: a.subject,
    aud: a.resource,
    client_id: a.client,
    scope: "relay",
    exp: 500,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(privateKey);
  const response = relay.http(
    "dot",
    a,
    new Request(a.resource, {
      method: "POST",
      headers: {
        host: a.host,
        "content-type": "application/json",
        authorization: `Bearer ${jwt}`,
        "mcp-protocol-version": "2025-11-25",
      },
      body: JSON.stringify({ jsonrpc: "2.0", method: "tools/list", id: 1 }),
    }),
  );
  config.active = false;
  assert.equal((await response).status, 503);
});
