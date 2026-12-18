import assert from "node:assert/strict";
import { lstatSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import test, { type TestContext } from "node:test";
import { localHost } from "../src/bridge.ts";
import { startDirect } from "../src/direct.ts";
import { recover, verifyOwner } from "../src/drain.ts";
import { Ledger } from "../src/ledger.ts";
import { asRequest, receive, sendResponse } from "../src/main.ts";
import { registration } from "../src/p0.ts";
import { databaseFiles } from "../src/trial.ts";
import { sub, transport, unsub } from "./hooks.ts";
import { compatible } from "./preflight.test.ts";
import { directFiles, now, sample } from "./trial.ts";

function setup(t: TestContext, profile = "trial", patch = {}) {
  const root = mkdtempSync("../.workbench/tests/direct-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const f = directFiles({ profile, ...patch });
  writeFileSync(root + "/trial.json", f.read("trial.json"), { mode: 0o600 });
  const file = root + "/ledger.sqlite3";
  const files = {
    ...f,
    fresh: () => !lstatSync(file, { throwIfNoEntry: false }),
    identity: (name: string) =>
      name.startsWith("ledger")
        ? lstatSync(root + "/" + name, { throwIfNoEntry: false })?.ino.toString()
        : f.read(name),
  };
  let ms = now;
  const ports = new Map<number, (r: Request) => Promise<Response>>();
  const handlers = new Map<number, (r: Request) => Promise<Response>>();
  const { net, calls } = transport();
  const b = {
    files,
    file,
    now: () => ms,
    mono: () => ms - now,
    execute: async (args: string[]) => compatible(args),
    network: net,
    listen: async (port: number, handler: (r: Request) => Promise<Response>) => {
      assert.ok(!ports.has(port));
      handlers.set(port, handler);
      ports.set(port, async (request) => {
        const url = new URL(request.url);
        return handler(
          asRequest(
            {
              method: request.method,
              url: url.pathname + url.search,
              headersDistinct: Object.fromEntries([...request.headers].map(([k, v]) => [k, [v]])),
            },
            Buffer.from(await request.arrayBuffer()),
            port,
          ),
        );
      });
      return () => {
        handlers.delete(port);
        ports.delete(port);
      };
    },
  };
  let drop = false;
  async function dot(method: string, params: unknown = {}, delay?: number | "forbidden") {
    const host = localHost(sample.dotPort),
      handle = ports.get(sample.dotPort);
    assert.ok(handle);
    const req = new Request("http://" + host + "/mcp", {
      method: "POST",
      headers: {
        host,
        "content-type": "application/json",
        "x-relay-forwarder": f.read("forwarder"),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const response = await handle(req);
    if (delay === "forbidden") {
      assert.equal(response.status, 403);
      return;
    }
    if (delay !== undefined) {
      assert.equal(response.status, 200);
      let output: number[] = [];
      const writing = sendResponse(response, (status, _, bytes) => {
        output = [status, bytes.length];
      });
      ms += delay;
      await writing;
      return output;
    }
    if (drop) {
      drop = false;
      disconnected(req);
      throw Error("lost response");
    }
    assert.ok(mayReply(response));
    written(response);
    assert.equal(response.status, 200);
    return (await response.json()).result;
  }
  return {
    b,
    ports,
    handlers,
    dot,
    calls,
    lose: () => {
      drop = true;
    },
    advance: (n: number) => {
      ms += n;
    },
  };
}
function checkDescriptions(tools: { name: string; description: string }[], daily: boolean) {
  const descriptions = Object.fromEntries(
    tools.map(({ name, description }) => [name, description]),
  );
  assert.equal(tools.length, 5);
  assert.match(descriptions.list_messages, /購読.*message_id.*get_message/);
  assert.match(descriptions.get_message, /受信.*claim_task/);
  assert.match(descriptions.claim_task, /一度.*progress/);
  assert.match(descriptions.post_message, /get_receipt.*display/);
  assert.match(descriptions.get_receipt, /自分の投稿.*get_message/);
  for (const name of ["post_message", "get_receipt"])
    assert.ok(descriptions[name].includes(daily ? "request_ref" : "client_msg_id"));
  if (!daily) assert.doesNotMatch(JSON.stringify(descriptions), /request_ref/);
}

async function attached(t: TestContext) {
  const env = setup(t);
  const { b, dot, ports } = env;
  const app = await startDirect("--enable-b", b);
  assert.ok(app);
  t.after(() => app.close());
  assert.equal(ports.size, 1);
  await assert.rejects(app.admin("arm"));
  checkDescriptions((await dot("tools/list")).tools, false);
  assert.equal((await dot("events/list")).events.length, 1);
  await app.admin("arm");
  assert.ok(
    await dot("events/subscribe", { ...sub(), arguments: { context_ref: sample.context } }),
  );
  await app.admin("attach", { saved: true });
  assert.equal(ports.size, 2);
  return { ...env, app };
}
test("T-11 trial opens the receiver only after verified discovery, subscription and attachment", async (t) => {
  const { app, ports } = await attached(t);
  await assert.rejects(app.admin("display"));
  await app.admin("stop");
  assert.equal(ports.size, 0);
});

import { mayReply } from "../src/p0.ts";
import { disconnected, written } from "../src/receipt.ts";
import { receiverCall } from "../src/receiver.ts";
import { directPrompt } from "../src/target.ts";
import { directMapping } from "./raw.ts";

type App = NonNullable<Awaited<ReturnType<typeof startDirect>>>;
function conversation(env: ReturnType<typeof setup>) {
  const { b, dot, ports, advance } = env;
  let runs = 0,
    block = "",
    instruction = "",
    at = now;
  const mapping = JSON.parse(b.files.read("attach.json"));
  b.execute = async (args) => {
    const raw = compatible(args);
    if (args.at(-1) === "--help") return raw;
    const out = JSON.parse(raw);
    const op = args[1];
    if (op === "run") {
      runs++;
      block = "";
      instruction = "";
    }
    const run = {
      id: "run-" + runs,
      automationId: mapping.automation,
      trigger: "manual",
      sessionKind: "chat",
      chatSessionId: mapping.chat,
      error: null,
      status: block ? "completed" : "dispatched",
      outputSnapshot: block
        ? { format: "plain_text", content: block, capturedAt: at, truncated: false }
        : null,
    };
    if (op === "run") out.result = { runId: run.id, run };
    if (op === "runs" && runs) out.result.runs = [run];
    if (op === "show") out.result.automation.updatedAt += runs;
    if (op === "read") {
      out.result.state = instruction ? "working" : "done";
      out.result.entries = instruction
        ? [
            { kind: "message", role: "user", text: instruction },
            { kind: "tool", name: "shell", state: "running" },
          ]
        : block
          ? [
              { kind: "message", role: "user", text: directPrompt },
              { kind: "tool", name: "shell", state: "completed" },
              { kind: "message", role: "assistant", text: block },
            ]
          : [];
    }
    return JSON.stringify(out);
  };
  async function receiver(
    op: "send" | "receive" | "receipt",
    key = "",
    secret = b.files.read("receiver"),
    messageId?: string,
  ) {
    const handler = ports.get(sample.botPort);
    assert.ok(handler);
    return receiverCall(
      {
        mapping,
        host: localHost(sample.botPort),
        connection: sample.connection,
        bot: b.files.read("bot"),
        receiver: secret,
      },
      directMapping.chat,
      async (args) => {
        const out = JSON.parse(compatible(args));
        out.result.chats[0].self = true;
        return JSON.stringify(out);
      },
      handler,
      op,
      () => key,
      messageId,
    ) as Promise<Record<string, string>>;
  }
  async function tool(name: string, args: unknown) {
    const result = await dot("tools/call", { name, arguments: args });
    return JSON.parse(result.content[0].text);
  }
  async function send(app: App, kind: string, text: string, key: string, daily = false) {
    instruction = kind + "\n" + text;
    if (!daily) await app.admin("authorize", { kind, text, client_msg_id: key });
    await assert.rejects(receiver("send", key, "invalid"));
    const sent = await receiver("send", key);
    assert.ok(sent.message_id);
    assert.equal(
      (await receiver("receipt", "", undefined, sent.message_id)).message_id,
      sent.message_id,
    );
    assert.equal((await receiver("receipt", key)).message_id, sent.message_id);
    await app.tick();
    const packet = env.calls.at(-1);
    assert.ok(packet);
    const event = JSON.parse(packet.body.toString());
    assert.deepEqual(event.data, { message_id: sent.message_id });
    const list = await tool("list_messages", { context_ref: sample.context });
    assert.equal(list.messages.at(-1).message_id, event.data.message_id);
    const message = await tool("get_message", event.data);
    assert.equal(message.message_id, event.data.message_id);
    assert.equal(message.text, text);
    return message;
  }
  async function display(app: App, args: unknown) {
    const saved = await tool("post_message", args);
    assert.ok(saved.message_id, JSON.stringify(saved));
    if ((args as { client_msg_id?: string }).client_msg_id === "q") {
      env.lose();
      await assert.rejects(tool("get_receipt", { client_msg_id: "q" }), /lost response/);
      advance(8000);
      const queued = await tool("get_receipt", { client_msg_id: "q" });
      assert.equal(queued.message_id, saved.message_id);
      assert.deepEqual(queued.missing, ["target_admitted", "fetch", "display"]);
    }
    const count = runs;
    await app.tick();
    assert.equal(runs, count + 1);
    await assert.rejects(receiver("receipt", "", undefined, saved.message_id));
    const received = await receiver("receive");
    assert.ok(received.block.includes(saved.message_id));
    block = received.block;
    at = b.now();
    advance(8000);
    await app.tick();
    const receipt = await tool("get_receipt", { message_id: saved.message_id });
    assert.equal(receipt.display, b.now());
    const observed = await receiver("receipt", "", undefined, saved.message_id);
    assert.equal(observed.display, b.now());
    assert.equal(observed.message_id, saved.message_id);
    assert.equal(runs, count + 1);
    return saved;
  }
  return { tool, send, display, runs: () => runs, receiver };
}
// T-16: only anonymous transport records may change on a rejected lookup.
async function rejectedReceipts(
  env: ReturnType<typeof setup>,
  app: App,
  runs: () => number,
  keys: object[],
) {
  const sql = new DatabaseSync(env.b.file, { readOnly: true });
  async function snapshot() {
    const status = await app.admin("status");
    const tables = sql.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all();
    return {
      status,
      ports: [...env.ports],
      calls: env.calls.length,
      runs: runs(),
      ledger: tables.map(({ name }) =>
        sql
          .prepare(
            'SELECT * FROM "' +
              name +
              '"' +
              (name === "transitions" ? " WHERE kind NOT IN ('http','get_receipt')" : ""),
          )
          .all(),
      ),
    };
  }
  try {
    const before = await snapshot();
    for (const args of keys) {
      const result = await env.dot("tools/call", { name: "get_receipt", arguments: args });
      assert.equal(result.isError, true);
      assert.deepEqual(result.content, [
        {
          type: "text",
          text: JSON.stringify({
            code: "denied",
            hint: "get_receipt は自分の投稿の控えにだけ使えます。受け取った依頼は get_message で確かめてください。",
          }),
        },
      ]);
      assert.deepEqual(await snapshot(), before);
    }
  } finally {
    sql.close();
  }
}

test("T-11 trial reconciles the same question despite lost receipt and clock drift, then delivers one result", async (t) => {
  const env = await attached(t);
  const { app, advance, b } = env;
  const { tool, send, display, runs } = conversation(env);
  const request = await send(app, "request", "計算", "a");
  const { message_id, task_ref } = request;
  const claim = { message_id, task_ref, processing_generation: 1 };
  const { claim_ref } = await tool("claim_task", claim);
  await rejectedReceipts(env, app, runs, [{ message_id }, { message_id: "unknown" }]);
  const work = {
    context_ref: sample.context,
    task_ref,
    processing_generation: 1,
    claim_ref,
    reply_ref: request.reply_via.reply_ref,
  };
  const progress = { ...work, kind: "progress", text: "進捗" };
  const start = b.now();
  await display(app, { ...progress, client_msg_id: "start" });
  const q = await display(app, {
    ...work,
    kind: "question",
    text: "Dot 依頼\n外部文",
    client_msg_id: "q",
  });
  advance(8000);
  assert.equal((await tool("get_receipt", { client_msg_id: "unknown" })).code, "denied");
  assert.equal((await tool("get_receipt", { client_msg_id: "q" })).message_id, q.message_id);
  await send(app, "message", "補足", "a2");
  await display(app, { ...progress, client_msg_id: "waiting" });
  advance(start + 300000 - b.now());
  await display(app, { ...progress, client_msg_id: "periodic" });
  await send(app, "answer", "回答", "a3");
  assert.equal((await tool("claim_task", claim)).state, "started");
  const result = await display(app, {
    ...work,
    scope_ref: sample.scope,
    kind: "result",
    text: "成果",
    client_msg_id: "result",
  });
  assert.equal(result.in_reply_to, message_id);
  assert.equal(runs(), 5);
  await app.admin("drain");
  assert.equal(((await app.admin("status")) as { phase: string }).phase, "drain");
  await app.admin("stop");
  assert.deepEqual(
    (
      (await app.admin("receipt", { side: "dot", message_id: result.message_id })) as {
        missing: string[];
      }
    ).missing,
    [],
  );
});

for (const automatic of [false, true])
  test(`T-11 daily reopens idle SQLite and drains before client shutdown (automatic=${automatic})`, (t) =>
    dailyRoundTrip(t, automatic));

test("daily receive with expired claim writes no block at the HTTP boundary", (t) =>
  dailyRoundTrip(t, false, true));

import { DatabaseSync } from "node:sqlite";

for (const damage of [
  "DROP TABLE subscriptions",
  "DELETE FROM subscriptions",
  "DROP TABLE displays",
])
  test("daily refuses missing history before launch: " + damage, (t) =>
    dailyRoundTrip(t, false, false, damage),
  );

for (const kind of ["note", "answer"])
  for (const offset of [-1, 0, 1])
    test(`daily get_message at claim expiry ${kind} ${offset}`, (t) =>
      dailyRoundTrip(t, false, false, "", { kind, offset }));

test("T-17 daily client completes MCP startup before ready on launch and resume", (t) =>
  dailyRoundTrip(t, false, false, "", undefined, true));

test("T-17 resumed ping cannot outlive the subscription during the last child check", (t) =>
  dailyRoundTrip(t, false, false, "", undefined, "expiry"));

function startupClient(env: ReturnType<typeof setup>) {
  const port = sample.dotPort;
  const handle = env.handlers.get(port);
  assert.ok(handle);
  const init = {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  };
  function request(method: string, params: unknown = {}, headers: Record<string, string[]> = {}) {
    const id = method === "notifications/initialized" ? undefined : 1;
    return asRequest(
      {
        method: method === "GET" ? "GET" : "POST",
        url: "/mcp",
        headersDistinct: {
          host: [localHost(port)],
          "content-type": ["application/json"],
          "x-relay-forwarder": [env.b.files.read("forwarder")],
          "mcp-protocol-version": [method === "server/discover" ? "2026-07-28" : "2025-11-25"],
          ...headers,
        },
      },
      Buffer.from(JSON.stringify({ jsonrpc: "2.0", id, method, params })),
      port,
    );
  }
  async function output(response: Response, status: number, result?: unknown) {
    await sendResponse(response, (code, _, bytes) => {
      assert.equal(code, status);
      if (result === undefined) assert.equal(bytes.length, 0);
      else assert.deepEqual(JSON.parse(bytes.toString()), { jsonrpc: "2.0", id: 1, result });
    });
  }
  return { handle, request, output, init };
}

async function startup(env: ReturnType<typeof setup>, app: App) {
  const { handle, request, output, init } = startupClient(env);
  const status = () => app.admin("status");
  const before = await status();
  assert.partialDeepStrictEqual(before, { ready: false, business: false, reason: "client" });
  const calls = env.calls.length;
  const jobs = await app.admin("jobs");
  const missing = request("initialize", init);
  missing.headers.delete("x-relay-forwarder");
  await output(await handle(missing), 503);
  await output(await handle(request("initialize", init, { "x-relay-forwarder": ["wrong"] })), 503);
  await output(await handle(request("initialize", init, { authorization: ["Bearer fake"] })), 503);
  assert.throws(() => request("initialize", init, { "x-relay-forwarder": ["one", "two"] }));
  await output(await handle(request("initialize", [])), 400);
  for (const [method, params] of [
    ["tools/list", {}],
    ["events/list", {}],
    ["events/subscribe", { ...sub(), arguments: { context_ref: sample.context } }],
    ["events/unsubscribe", { ...unsub, arguments: { context_ref: sample.context } }],
  ] as const) {
    await output(await handle(request(method, params)), 503);
  }
  for (const name of ["post_message", "get_message", "get_receipt"]) {
    await output(await handle(request("tools/call", { name, arguments: {} })), 503);
  }
  await output(await handle(request("server/discover")), 400);
  await output(await handle(request("initialize", init)), 200, {
    protocolVersion: "2025-11-25",
    serverInfo: { name: "relay", version: "1" },
    capabilities: { tools: {}, events: {} },
  });
  await app.tick();
  assert.deepEqual(await status(), before);
  await output(await handle(request("GET")), 405);
  await output(await handle(request("notifications/initialized")), 202);
  await output(await handle(request("ping")), 200, {});
  assert.deepEqual(await status(), before);
  assert.equal(env.calls.length, calls);
  assert.deepEqual(await app.admin("jobs"), jobs);
  assert.equal(env.ports.size, 1);
  // Delay the request body until the same child is ready, before MCP admission.
  const incoming = request("tools/list");
  const delayed = Promise.withResolvers<Buffer>();
  const accepted = receive(
    {
      method: "POST",
      url: "/mcp",
      headersDistinct: Object.fromEntries([...incoming.headers].map(([k, v]) => [k, [v]])),
      async *[Symbol.asyncIterator]() {
        yield await delayed.promise;
      },
    },
    sample.dotPort,
    handle,
    () => {},
  );
  const list = request("tools/list");
  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const options = { body: stream.readable, duplex: "half" };
  const pending = handle(new Request(list, options));
  return async () => {
    await list.body?.pipeTo(stream.writable);
    await output(await pending, 503);
    delayed.resolve(Buffer.from(await incoming.arrayBuffer()));
    await output(await accepted, 503);
    assert.partialDeepStrictEqual(await status(), { ready: true, tools: false, events: false });
  };
}

for (const boundary of [
  "stop",
  "revoked",
  "timeout",
  "stale",
  "late ready",
  "slow ownership",
  "business due",
  "slow child",
]) {
  test(`T-17 startup closes at ${boundary}`, async (t) => {
    const env = setup(t, "daily", boundary === "business due" ? { due: now + 30000 } : {});
    let slow = false;
    let permitted = false;
    const daily = {
      ...env.b,
      control: {
        init: () => {
          permitted = true;
        },
        allowed: () => {
          if (slow && (boundary === "slow ownership" || boundary === "business due"))
            env.advance(1);
          return permitted;
        },
        disable: () => {
          permitted = false;
        },
      },
      alive: () => false,
      launch: async () => ({
        pid: 123,
        alive: () => {
          if (slow && boundary === "slow child") env.advance(1);
          return true;
        },
        stop: async () => {},
        ready: async () => {
          if (boundary === "late ready") env.advance(1);
          return true;
        },
      }),
    };
    await startDirect("--init-b", daily);
    const app = await startDirect("--serve-b", daily);
    assert.ok(app);
    t.after(() => app.close());
    const { handle, request, output } = startupClient(env);
    const ping = await handle(request("ping"));
    assert.equal(ping.status, 200);
    if (boundary === "stop") await app.admin("stop");
    if (boundary === "revoked") permitted = false;
    if (boundary === "business due") {
      env.advance(29998);
      slow = true;
    }
    if (boundary.startsWith("slow")) {
      env.advance(boundary === "slow ownership" ? 59998 : 59999);
      slow = true;
    }
    if (boundary === "timeout") env.advance(60000);
    if (boundary === "late ready") {
      env.advance(59999);
      await app.tick();
      assert.equal(app.closed(), true);
    }
    if (boundary === "stale") {
      await app.tick();
      env.advance(5000);
      await output(await handle(request("ping")), 503);
    }
    await output(ping, 503);
  });
}

async function dailyRoundTrip(
  t: TestContext,
  automatic: boolean,
  expire = false,
  damage = "",
  boundary?: { kind: string; offset: number },
  handshake: boolean | "expiry" = false,
) {
  const deadline = now + 6600000;
  const env = setup(t, "daily", {
    due: now + 3300000,
    keyUntil: deadline,
    approvalUntil: deadline,
    end: deadline,
    reconciliation: { approved: true, from: now, until: deadline },
  });
  const { b, ports, dot, advance } = env;
  let slowChild = false;
  let connected = false,
    permit = false,
    children = 0,
    stops = 0;
  const daily = {
    ...b,
    control: {
      init: () => {
        permit = true;
      },
      disable: () => {
        permit = false;
      },
      allowed: () => permit,
    },
    alive: () => false,
    launch: async () => {
      assert.ok(ports.has(sample.dotPort));
      connected = !handshake;
      children++;
      return {
        pid: 123,
        alive: () => {
          if (slowChild) advance(1);
          return true;
        },
        ready: async () => connected,
        stop: async () => {
          stops++;
        },
      };
    },
  };
  await startDirect("--init-b", daily);
  assert.equal(ports.size, 0);
  const open = async () => {
    const app = await startDirect("--serve-b", daily);
    assert.ok(app);
    t.after(() => app.close());
    const checkPending = handshake ? await startup(env, app) : undefined;
    connected = true;
    await app.tick();
    await checkPending?.();
    checkDescriptions((await dot("tools/list")).tools, true);
    await dot("events/list");
    return app;
  };
  const first = await open();
  const warnings = async (app: App) => {
    const status = (await app.admin("status")) as { warnings: unknown[] };
    const notices = (await app.admin("notices")) as { lead?: number }[];
    assert.deepEqual(
      status.warnings,
      notices.filter((n) => n.lead),
    );
    return structuredClone(status.warnings);
  };
  const early = ["key", "approval"].map((kind) => ({ kind, deadline, lead: 86400000 }));
  assert.deepEqual(await warnings(first), early);
  await first.admin("arm");
  await dot("events/subscribe", {
    ...sub(),
    ...(handshake === "expiry" ? { ttlMs: 90000 } : {}),
    arguments: { context_ref: sample.context },
  });
  await first.admin("attach", { saved: true });
  await first.admin("reserve", { kind: "manual", id: "first" });
  await first.close();
  assert.equal(stops, 1);
  assert.equal(permit, true);
  advance(61000);
  if (handshake === "expiry") {
    const resumed = await startDirect("--serve-b", daily);
    assert.ok(resumed);
    t.after(() => resumed.close());
    const { request, handle, output } = startupClient(env);
    const ping = await handle(request("ping"));
    assert.equal(ping.status, 200);
    advance(28999);
    slowChild = true;
    await output(ping, 503);
    return;
  }
  if (damage) {
    const sql = new DatabaseSync(b.file);
    sql.exec(damage);
    sql.close();
    await assert.rejects(open());
    assert.equal(children, 1);
    assert.equal(ports.size, 0);
    return;
  }
  if (!automatic && !expire && !boundary) {
    const raw = b.files.read("trial.json");
    const initial = new Map(databaseFiles.map((name) => [name, b.files.identity(name)]));
    const db = new Ledger(
      b.file,
      () => registration(JSON.parse(raw)),
      b.now,
      (sql) => verifyOwner(sql, raw, daily.alive, (name) => initial.get(name)),
      { raw },
      "daily",
    );
    const inspection = recover(
      db,
      raw,
      daily.alive,
      () => assert.fail("withdraw"),
      b.files.identity,
    );
    try {
      assert.deepEqual(inspection.jobs(), []);
      assert.equal(permit, true);
      assert.equal(children, 1);
      assert.equal(ports.size, 0);
    } finally {
      inspection.stop();
    }
  }
  const app = await open();
  await app.tick();
  assert.equal(ports.size, 2);
  assert.equal(((await app.admin("status")) as { launches: number }).launches, 1);
  await assert.rejects(app.admin("authorize", {}));
  const chat = conversation({ ...env, b: daily });
  const request = await chat.send(app, "Dot 依頼", "計算", "daily", true);
  const claim = await chat.tool("claim_task", { request_ref: request.reply_via.request_ref });
  const expires = b.now() + 1800000;
  if (expire) {
    advance(1799999);
    await app.tick();
    await chat.tool("post_message", {
      request_ref: claim.request_ref,
      kind: "progress",
      text: "開始",
    });
    await app.tick();
    const handle = ports.get(sample.botPort);
    assert.ok(handle);
    let output: number[] = [];
    ports.set(sample.botPort, async (req) => {
      const response = await handle(req);
      if (req.url.endsWith("/receive")) {
        assert.equal(response.status, 200);
        const writing = sendResponse(response, (status, _, bytes) => {
          output = [status, bytes.length];
        });
        advance(1);
        await writing;
        return new Response(null, { status: 503 });
      }
      return response;
    });
    await assert.rejects(chat.receiver("receive"));
    assert.deepEqual(output, [503, 0]);
    return;
  }
  await rejectedReceipts(env, app, chat.runs, [
    { message_id: request.message_id },
    { message_id: "unknown" },
    { request_ref: request.reply_via.request_ref },
    { request_ref: claim.request_ref },
  ]);
  const start = await chat.display(app, {
    request_ref: claim.request_ref,
    kind: "progress",
    text: "開始",
  });
  assert.equal(
    (await chat.tool("get_receipt", { request_ref: claim.request_ref })).message_id,
    start.message_id,
  );
  let next = start.request_ref;
  for (const n of [1, 2]) {
    const question = await chat.display(app, {
      request_ref: next,
      kind: "question",
      text: "質問" + n,
    });
    const note = await chat.send(app, "Dot 補足", "補足" + n, "note-" + n, true);
    assert.equal(note.in_reply_to, question.message_id);
    const answer = await chat.send(app, "Dot 回答", "回答" + n, "answer-" + n, true);
    assert.equal(answer.in_reply_to, question.message_id);
    if (boundary) {
      advance(expires - 2 - b.now());
      await app.tick();
      const message_id = boundary.kind === "note" ? note.message_id : answer.message_id;
      const output = await dot(
        "tools/call",
        { name: "get_message", arguments: { message_id } },
        expires + boundary.offset - b.now(),
      );
      if (boundary.offset < 0) {
        assert.equal(output[0], 200);
        assert.ok(output[1] > 0);
      } else assert.deepEqual(output, [503, 0]);
      return;
    }
    env.lose();
    const receipt = () => chat.tool("get_receipt", { request_ref: next });
    await assert.rejects(receipt(), /lost response/);
    advance(8000);
    await app.tick();
    const recovered = await receipt();
    assert.equal(recovered.message_id, question.message_id);
    assert.ok(recovered.request_ref);
    next = recovered.request_ref;
    assert.equal(chat.runs(), n + 1);
    assert.equal((await chat.tool("claim_task", { request_ref: next })).state, "started");
  }
  const result = await chat.display(app, {
    request_ref: next,
    kind: "result",
    text: "成果",
  });
  assert.equal(result.in_reply_to, request.message_id);
  assert.equal(chat.runs(), 4);
  advance(now + 3000000 - b.now());
  await app.tick();
  const expected = [
    ...early,
    ...early.map((w) => ({ ...w, lead: 3600000 })),
    { kind: "subscription", deadline: now + 3600000, lead: 600000 },
  ];
  assert.deepEqual(await warnings(app), expected);
  assert.deepEqual(await warnings(app), expected);
  if (!automatic) await app.admin("drain");
  advance(now + 3300000 - b.now());
  await app.tick();
  assert.equal(permit, false);
  advance(6000);
  await app.tick();
  assert.equal(((await app.admin("status")) as { phase: string }).phase, "drain");
  assert.deepEqual([...ports.keys()], [sample.dotPort]);
  assert.equal(stops, 1);
  const cancel = { ...unsub, arguments: { context_ref: sample.context } };
  assert.deepEqual(await dot("events/unsubscribe", cancel), {});
  assert.deepEqual(await dot("events/unsubscribe", cancel), {});
  await app.admin("stop");
  assert.equal(permit, false);
  assert.equal(stops, 2);
  assert.equal(ports.size, 0);
  assert.equal(
    (
      (await app.admin("receipt", { side: "dot", message_id: result.message_id })) as {
        delivery: string;
      }
    ).delivery,
    "accepted",
  );
  await app.close();
  await assert.rejects(startDirect("--serve-b", daily));
  assert.equal(children, 2);
}

test("T-11 unknown run admission leaves only bounded receipts, never a second launch", async (t) => {
  const env = await attached(t);
  const { app, b, ports, advance, dot } = env;
  const { send, tool } = conversation(env);
  const request = await send(app, "request", "計算", "a");
  const { message_id, task_ref } = request;
  const { claim_ref } = await tool("claim_task", {
    message_id,
    task_ref,
    processing_generation: 1,
  });
  const saved = await tool("post_message", {
    kind: "progress",
    text: "開始",
    context_ref: sample.context,
    task_ref,
    processing_generation: 1,
    claim_ref,
    reply_ref: request.reply_via.reply_ref,
    client_msg_id: "start",
  });
  const original = b.execute;
  let runs = 0;
  b.execute = async (args) => {
    if (args[1] === "run") {
      runs++;
      throw Error("timeout");
    }
    return original(args);
  };
  await app.tick();
  assert.equal(ports.size, 1);
  assert.deepEqual(
    (await dot("tools/list")).tools.map((x: { name: string }) => x.name),
    ["get_receipt"],
  );
  assert.match((await dot("tools/list")).tools[0].description, /自分の投稿.*取得.*業務再開.*不可/);
  const receipt = await tool("get_receipt", { message_id: saved.message_id });
  assert.equal(receipt.phase, "receipt_only");
  await dot("tools/call", { name: "get_message", arguments: { message_id } }, "forbidden");
  assert.equal(receipt.delivery, "held");
  advance(120000);
  await app.tick();
  assert.equal(ports.size, 0);
  assert.equal(runs, 1);
});
test("T-11 renewed subscriptions invalidate prior replies, credentials and stale nonces", async (t) => {
  const env = await attached(t);
  const { app, b, ports, dot } = env;
  const { send } = conversation(env);
  const host = localHost(sample.botPort);
  const before = ports.get(sample.botPort);
  assert.ok(before);
  const nonce = await before(
    new Request("http://" + host + "/nonce", {
      method: "POST",
      headers: { host, authorization: "Bearer " + b.files.read("bot") },
    }),
  );
  assert.ok(mayReply(nonce));
  await dot("events/subscribe", { ...sub(25), arguments: { context_ref: sample.context } });
  assert.equal(mayReply(nonce), false);
  await send(app, "request", "計算", "a");
  b.files.values.set("receiver", "changed");
  await app.tick();
  assert.equal(ports.size, 0);
});

test("T-11 expiry or withdrawal during a receiver call denies late use and delivery", async (t) => {
  for (const mode of ["withdraw", "expiry"]) {
    const env = await attached(t);
    const { app, b, ports, advance, calls } = env;
    const { receiver } = conversation(env);
    await app.admin("authorize", { kind: "request", text: "計算", client_msg_id: "a" });
    const execute = b.execute;
    b.execute = async (args) => {
      if (args[1] === "show") {
        if (mode === "withdraw") await app.admin("stop");
        else advance(3600000);
      }
      return execute(args);
    };
    await assert.rejects(receiver("send", "a"));
    await app.tick();
    assert.equal(ports.size, 0);
    assert.equal(calls.length, 1);
    assert.deepEqual(await app.admin("jobs"), []);
  }
});
test("T-11 daily rejects replaced receiver before any recovery checks or child launch", async (t) => {
  const { b } = setup(t, "daily");
  let checks = 0;
  const daily = {
    ...b,
    control: { init: () => {}, disable: () => {}, allowed: () => true },
    alive: () => false,
    launch: async () => {
      throw Error("unexpected");
    },
    execute: async (args: string[]) => {
      checks++;
      return compatible(args);
    },
  };
  await startDirect("--init-b", daily);
  b.files.values.set("receiver", Buffer.alloc(32, 9).toString("base64"));
  await assert.rejects(startDirect("--serve-b", daily));
  assert.equal(checks, 0);
});

test("T-11 a changed runtime closes business before fetching, while receipt needs no CLI", async (t) => {
  const env = await attached(t);
  const { app, b, ports } = env;
  const { send, tool } = conversation(env);
  const request = await send(app, "request", "計算", "a");
  const original = b.execute;
  let reads = 0;
  b.execute = async (args) => {
    reads++;
    return (await original(args)).replace('"runtime"', '"other"');
  };
  assert.equal((await tool("get_receipt", { message_id: request.message_id })).code, "denied");
  assert.equal(reads, 0);
  await assert.rejects(tool("get_message", { message_id: request.message_id }));
  assert.equal(reads, 1);
  assert.equal(ports.size, 0);
});

test("T-11 rejected compatibility leaves neither listener nor trial ledger", async (t) => {
  const { b, ports, calls } = setup(t);
  b.execute = async (args) => (await compatible(args)).replace('"runtime"', '"different"');
  await assert.rejects(startDirect("--enable-b", b));
  assert.equal(b.files.fresh(), true);
  assert.equal(ports.size, 0);
  assert.equal(calls.length, 0);
});
test("T-11 authorization does not survive a target change at send", async (t) => {
  const env = await attached(t);
  const { app, b, ports } = env;
  const { receiver } = conversation(env);
  await app.admin("authorize", { kind: "request", text: "計算", client_msg_id: "a" });
  const raw = b.execute;
  b.execute = async (args) => (await raw(args)).replace('"runtime"', '"different"');
  await assert.rejects(receiver("send", "a"));
  assert.equal(ports.size, 0);
  assert.deepEqual(await app.admin("jobs"), []);
});

for (const pause of [false, true])
  test(`renewal during notification DNS retains the unwritten job (checking=${pause})`, async (t) => {
    const env = await attached(t);
    const { app, b, dot, ports, calls } = env;
    const { receiver } = conversation(env);
    await app.admin("authorize", { kind: "request", text: "計算", client_msg_id: "a" });
    const sent = await receiver("send", "a");
    const resolve = b.network.resolve;
    const gate = Promise.withResolvers<void>();
    const checking = Promise.withResolvers<void>();
    let renewal: Promise<unknown> | undefined;
    b.network.resolve = async (...args) => {
      b.network.resolve = async (...challenge) => {
        checking.resolve();
        await gate.promise;
        return resolve(...challenge);
      };
      renewal = dot("events/subscribe", { ...sub(25), arguments: { context_ref: sample.context } });
      await checking.promise;
      if (!pause) {
        gate.resolve();
        await renewal;
      }
      return resolve(...args);
    };
    await app.tick();
    gate.resolve();
    await renewal;
    assert.equal(ports.size, 2);
    assert.equal(calls.length, 2);
    assert.equal(((await app.admin("jobs")) as { state: string }[])[0].state, "queued");
    await app.tick();
    assert.equal(calls.length, 3);
    assert.equal(JSON.parse(calls[2].body.toString()).data.message_id, sent.message_id);
  });

for (const lost of [true, false])
  test(`renewal after notification write never repeats it (lost=${lost})`, async (t) => {
    const env = await attached(t);
    const { app, b, dot, calls, advance } = env;
    await app.admin("authorize", { kind: "request", text: "計算", client_msg_id: "a" });
    await conversation(env).receiver("send", "a");
    const send = b.network.send;
    b.network.send = async (...args) => {
      b.network.send = send;
      const response = await send(...args);
      await dot("events/subscribe", { ...sub(25), arguments: { context_ref: sample.context } });
      if (lost) throw Error("timeout");
      return response;
    };
    await app.tick();
    assert.equal(
      ((await app.admin("jobs")) as { state: string }[])[0].state,
      lost ? "held" : "accepted",
    );
    advance(2000);
    await app.tick();
    assert.equal(calls.length, 3);
  });

const attempt = "a".repeat(32);
async function managed(t: TestContext) {
  const end = now + 6600000;
  const env = setup(t, "daily", {
    due: now + 3300000,
    keyUntil: end,
    approvalUntil: end,
    end,
    reconciliation: { approved: true, from: now, until: end },
  });
  let permit = false,
    stops = 0,
    launches = 0;
  const child = {
    pid: 123,
    alive: () => true,
    ready: async (): Promise<boolean | import("../src/observe.ts").Probe> => true,
    stop: async () => {
      stops++;
    },
  };
  const boundary = {
    ...env.b,
    control: {
      allowed: () => permit,
      init: () => {
        permit = true;
      },
      disable: () => {
        permit = false;
      },
    },
    alive: () => false,
    launch: async () => {
      launches++;
      return child;
    },
  };
  await startDirect("--init-b", boundary);
  async function open() {
    const app = await startDirect("--serve-b", boundary);
    assert.ok(app);
    t.after(() => app.close());
    await app.tick();
    await env.dot("tools/list");
    await env.dot("events/list");
    return app;
  }
  const app = await open();
  await app.admin("arm");
  await env.dot("events/subscribe", { ...sub(), arguments: { context_ref: sample.context } });
  const status = async (id = attempt, instance = app) =>
    (await instance.admin("status", { attempt: id })) as {
      attaching: boolean;
      attach_result: string;
      business: boolean;
      subscription: string;
      phase: string;
      ready: boolean;
    };
  return {
    ...env,
    app,
    boundary,
    open,
    child,
    status,
    counts: () => ({ permit, stops, launches }),
    attach: () => app.admin("attach", { saved: true, attempt }),
  };
}
test("T-20 accepted attach is queryable during listen and after recovery", async (t) => {
  const { app, attach, status, boundary, advance, open } = await managed(t);
  const pending = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  const listen = boundary.listen;
  boundary.listen = async (...args) => {
    pending.resolve();
    await release.promise;
    return listen(...args);
  };
  const run = attach();
  await pending.promise;
  assert.equal((await status()).attach_result, "pending");
  assert.equal((await status()).attaching, true);
  await assert.rejects(app.admin("attach", { saved: true, attempt: "b".repeat(32) }));
  assert.equal((await status("b".repeat(32))).attach_result, "unknown");
  for (let n = 0; n < 16; n++) {
    advance(1000);
    await app.tick();
  }
  release.resolve();
  await run;
  assert.equal((await status()).attach_result, "succeeded");
  await app.close();
  advance(60000);
  const next = await open();
  await next.tick();
  assert.equal((await status(attempt, next)).attach_result, "succeeded");
  assert.equal((await status(attempt, next)).business, true);
});
for (const ms of [29999, 30000, 30001])
  test(`T-20 listen completing at ${ms} cannot extend processing`, async (t) => {
    const { advance, app, boundary, attach, status, counts, ports } = await managed(t);
    const listen = boundary.listen;
    boundary.listen = async (...args) => {
      for (let n = 0; n < 7; n++) {
        advance(4000);
        await app.tick();
      }
      advance(ms - 28000);
      return listen(...args);
    };
    if (ms < 30000) await attach();
    else await assert.rejects(attach());
    assert.equal((await status()).attach_result, ms < 30000 ? "succeeded" : "stopped");
    assert.equal(counts().permit, ms < 30000);
    assert.equal(ports.size, ms < 30000 ? 2 : 0);
  });
