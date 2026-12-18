import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { bridge, localHost } from "../src/bridge.ts";
import { Ledger, type Registration } from "../src/ledger.ts";
import { startB } from "../src/p0.ts";
import { fixtureCheck } from "./fixture.ts";
import { sub, transport, unsub } from "./hooks.ts";
import { cli, mapping } from "./raw.ts";
import { files, now, sample } from "./trial.ts";

async function setup(t: TestContext, reads = 0, timing = { end: sample.end, due: sample.due }) {
  const f = files({ ...sample, reads, ...timing });
  const { net, calls } = transport();
  let ms = now;
  const offset = { wall: 0, mono: 0 };
  const commands: string[] = [];
  const raw = { listening: async () => {}, execute: async (args: string[]) => cli(args) };
  f.values.set(
    "attach.json",
    JSON.stringify({ ...mapping, trial: sample.context, range: sample.range }),
  );
  let preserved: Request | undefined;
  const handlers = new Map<number, (r: Request) => Promise<Response>>();
  const ports = new Map<number, (r: Request) => Promise<Response>>();
  const app = await startB(["--enable-b", "trial.json"], {
    files: () => f,
    now: () => ms + offset.wall,
    mono: () => ms - now + offset.mono,
    network: net,
    database: (r: Registration) =>
      new Ledger(
        ":memory:",
        () => r,
        () => ms,
      ),
    execute: (_file: string) => async (args: string[]) => {
      commands.push(args[1]);
      return raw.execute(args);
    },
    listen: async (port: number, handler: (r: Request) => Promise<Response>) => {
      if (port === sample.botPort) await raw.listening();
      handlers.set(port, handler);
      ports.set(port, async (r) =>
        handler(
          asRequest(
            {
              method: r.method,
              url: new URL(r.url).pathname,
              headersDistinct: Object.fromEntries([...r.headers].map(([k, v]) => [k, [v]])),
            },
            Buffer.from(await r.arrayBuffer()),
            port,
          ),
        ),
      );
      return (reply?: Request) => {
        preserved = reply;
        ports.delete(port);
      };
    },
  });
  t.after(() => app.close());
  const dot = async (method: string, params: unknown = {}) => {
    const host = localHost(sample.dotPort);
    const handler = ports.get(sample.dotPort);
    assert.ok(handler);
    return handler(
      new Request(`http://${host}/mcp`, {
        method: "POST",
        headers: {
          host,
          "content-type": "application/json",
          "x-relay-forwarder": f.read("forwarder"),
        },
        body: JSON.stringify({ jsonrpc: "2.0", method, id: 1, params }),
      }),
    );
  };
  return {
    app,
    offset,
    preserved: () => preserved,
    raw,
    ports,
    handlers,
    dot,
    commands,
    calls,
    net,
    f,
    time: () => ms,
    advance: (n: number) => {
      ms += n;
    },
  };
}
test("T-12 discovery and subscription precede any Bot use", async (t) => {
  const { app, ports, dot, commands } = await setup(t);
  assert.equal(ports.size, 1);
  await assert.rejects(app.admin("attach"));
  await assert.rejects(app.admin("arm"));
  assert.equal((await (await dot("tools/list")).json()).result.tools.length, 5);
  assert.equal((await (await dot("events/list")).json()).result.events.length, 1);
  await app.admin("arm");
  assert.ok((await (await dot("events/subscribe", sub())).json()).error);
  await assert.rejects(app.admin("attach"));
  assert.deepEqual(commands, []);
});

import { generate, grade } from "../src/reading.ts";
import { reader } from "./reader.ts";

const context_ref = sample.context;
async function armed(t: TestContext, timing?: { end: number; due: number }) {
  const env = await setup(t, 0, timing);
  await env.dot("tools/list");
  await env.dot("events/list");
  await env.app.admin("arm");
  await env.app.admin("reserve", { kind: "manual", id: "monitor" });
  return env;
}

test("T-01 status reports the absolute subscription deadline through renewal", async (t) => {
  const short = { end: now + 1800000, due: now + 900000 };
  for (const [ttlMs, duration, timing] of [
    [90001, 90001],
    [7200000, 3600000],
    [undefined, 3600000],
    [3600000, 1800000, short],
  ] as const) {
    const { app, dot, advance } = await armed(t, timing);
    const subscribe = async (ttlMs?: number) =>
      (
        await (
          await dot("events/subscribe", { ...sub(), arguments: { context_ref }, ttlMs })
        ).json()
      ).result;
    async function checkDeadline(expected: string) {
      const status = await app.admin("status");
      assert.ok(status && typeof status === "object" && "subscription" in status);
      assert.equal(status.subscription, "active");
      assert.equal(status.subscription_until, expected);
    }
    const first = await subscribe(ttlMs);
    const expected = new Date(now + duration).toISOString();
    assert.equal(first.refreshBefore, expected);
    await checkDeadline(expected);
    advance(1234);
    await checkDeadline(expected);
    const renewed = await subscribe(120003);
    assert.equal(renewed.id, first.id);
    const next = new Date(now + 1234 + 120003).toISOString();
    assert.equal(renewed.refreshBefore, next);
    await checkDeadline(next);
  }
});

test("T-02 status exposes a deadline only while active and has no side effects", async (t) => {
  const { app, dot, calls, commands, net, advance, ports } = await armed(t);
  async function checkStatus(subscription: string, subscription_until: string | null) {
    const challenges = subscription === "none" ? 0 : 1;
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(await app.admin("status"), {
        launches: 1,
        reads: 0,
        cents: 0,
        challenges,
        phase: subscription === "off" ? "stop" : "active",
        pending: subscription === "checking" ? 1 : 0,
        subscription,
        subscription_until,
        attached: false,
      });
      assert.equal(calls.length, challenges);
      assert.deepEqual(commands, []);
    }
  }
  await checkStatus("none", null);
  const send = net.send;
  net.send = async (...args) => {
    const response = await send(...args);
    advance(123);
    await checkStatus("checking", null);
    return response;
  };
  const response = await dot("events/subscribe", {
    ...sub(),
    arguments: { context_ref },
    ttlMs: 90001,
  });
  assert.ok((await response.json()).result.id);
  advance(90000 - 123);
  await checkStatus("active", new Date(now + 90001).toISOString());
  advance(1);
  await checkStatus("off", null);
  assert.equal(ports.size, 0);
});

async function active(t: TestContext) {
  const env = await setup(t);
  const { app, dot, ports, f } = env;
  await dot("tools/list");
  await dot("events/list");
  await app.admin("arm");
  await app.admin("reserve", { kind: "manual", id: "monitor" });
  const response = await (
    await dot("events/subscribe", { ...sub(), arguments: { context_ref } })
  ).json();
  assert.ok(response.result.id);
  await app.admin("reserve", { kind: "manual", id: "initial" });
  await app.admin("attach", { saved: true });
  async function tool(side: string, name: string, args: unknown) {
    const params = { name, arguments: args };
    if (side === "dot")
      return JSON.parse((await (await dot("tools/call", params)).json()).result.content[0].text);
    const bot = ports.get(sample.botPort);
    assert.ok(bot);
    const out: string[] = [];
    assert.ok(
      await bridge(
        f,
        [
          Buffer.from(
            `${JSON.stringify({ jsonrpc: "2.0", method: "tools/call", params, id: 42 })}\n`,
          ),
        ],
        bot,
        (s) => out.push(s),
        env.time,
      ),
    );
    return JSON.parse(JSON.parse(out[0]).result.content[0].text);
  }
  return { ...env, tool };
}
for (const mode of [
  "automatic",
  "manual",
  "unavailable",
  "missing",
  "mismatch",
  "no-display",
  "accepted-only",
]) {
  test(`T-12 both MCP ends, resumed result and control: ${mode}`, async (t) => {
    const { app, tool, time, advance, calls, commands, dot, ports, net } = await active(t);
    const timeline: string[] = [];
    const ids: string[] = [];
    const material = generate();
    async function fetchMessage(side: string, id: string) {
      const list = await tool(side, "list_messages", { context_ref });
      assert.equal(list.messages.at(-1).message_id, id);
      const message = await tool(side, "get_message", { message_id: id });
      if (timeline.length < 4 && side === "dot") timeline.push("fetch");
      return message;
    }
    const receive = net.send;
    let notified: string | undefined;
    let started: Promise<Awaited<ReturnType<typeof fetchMessage>>> | undefined;
    function launch(source: "automatic" | "manual") {
      assert.ok(notified);
      timeline.push(source);
      started = fetchMessage("dot", notified);
    }
    net.send = async (...args) => {
      const response = await receive(...args);
      if (!notified && response.status === 200 && !args[2].verification) {
        notified = JSON.parse(args[2].body.toString()).data.message_id;
        timeline.push("notification");
        if (mode !== "manual" && mode !== "accepted-only") launch("automatic");
      }
      return response;
    };
    async function send(
      side: string,
      kind: string,
      text: string,
      extra: Record<string, unknown> = {},
    ) {
      const other = side === "dot" ? "orca" : "dot";
      const post = { context_ref, kind, text, client_msg_id: `msg-${ids.length}`, ...extra };
      const queued = await tool(side, "post_message", post);
      assert.equal(queued.receipt, "queued");
      const { message_id } = queued;
      ids.push(message_id);
      if (kind === "request") {
        assert.equal(calls.length, 1);
        timeline.push("other work");
      }
      await app.tick();
      if (kind === "request") {
        assert.equal(notified, message_id);
        if (mode === "manual") {
          assert.equal(started, undefined);
          await app.admin("reserve", { kind: "manual", id: "assisted" });
          launch("manual");
        }
        if (!started) return;
      }
      const read = await (kind === "request" ? started : fetchMessage(other, message_id));
      assert.equal(read.text, text);
      assert.equal(read.message_id, message_id);
      assert.equal(read.in_reply_to, queued.in_reply_to);
      if (mode === "no-display" && kind === "result") {
        const receipt = await tool(side, "get_receipt", { message_id });
        assert.deepEqual(receipt.missing, ["display"]);
        return read;
      }
      if (side === "dot")
        await app.admin("display", {
          trial: context_ref,
          actor: mapping.bot,
          chat: mapping.chat,
          generation: 1,
          source: "dot",
          at: time(),
          message_id,
          text,
          runId: "accepted",
          display: "seen",
        });
      else
        assert.equal(JSON.parse(calls.at(-1)?.body.toString() ?? "{}").data.message_id, message_id);
      const receipt = await tool(side, "get_receipt", { message_id });
      assert.deepEqual(receipt.missing, []);
      return read;
    }
    const recorded = new Set<string>();
    if (mode !== "unavailable" && mode !== "accepted-only") {
      assert.deepEqual(await app.admin("reserve", { kind: "read", id: "read-a-1" }), {
        reserved: true,
      });
      recorded.add("a-1");
    }
    const request = await send(
      "orca",
      "request",
      JSON.stringify({
        spec: material.request,
        confirmation: recorded.size && mode !== "missing" ? "記帳・事前確認済み" : undefined,
        alias: recorded.size ? (mode === "mismatch" ? "a-2" : "a-1") : undefined,
      }),
    );
    if (mode === "accepted-only") {
      assert.equal(request, undefined);
      assert.deepEqual(timeline, ["other work", "notification"]);
      return;
    }
    const task_ref = request.task_ref,
      processing_generation = 1;
    const claim = () =>
      tool("dot", "claim_task", {
        task_ref,
        processing_generation,
        message_id: request.message_id,
      });
    const { claim_ref } = await claim();
    assert.deepEqual(
      timeline,
      mode === "manual"
        ? ["other work", "notification", "manual", "fetch"]
        : ["other work", "notification", "automatic", "fetch"],
    );
    const work = {
      task_ref,
      processing_generation,
      claim_ref,
      reply_ref: request.reply_via.reply_ref,
    };
    await send("dot", "progress", "started", work);
    const q = await send("dot", "question", "tax?", work);
    const note = { task_ref, processing_generation, reply_ref: q.reply_via.reply_ref };
    await send("orca", "message", "pending", note);
    await send("dot", "progress", "waiting", work);
    advance(300000);
    await send("dot", "progress", "still waiting", work);
    const answer = await send("orca", "answer", "11/10 then cap", note);
    assert.equal(answer.in_reply_to, q.message_id);
    assert.equal((await claim()).state, "started");
    advance(1);
    const { spec, confirmation, alias } = JSON.parse(request.text) as {
      spec: typeof material.request;
      confirmation?: string;
      alias?: string;
    };
    const permitted = confirmation === "記帳・事前確認済み" && !!alias && recorded.delete(alias);
    const expectedRead = !["unavailable", "missing", "mismatch"].includes(mode);
    if (expectedRead) {
      assert.equal(confirmation, "記帳・事前確認済み");
      assert.equal(alias, "a-1");
    }
    let reads = 0;
    let input = 0,
      cap = 0;
    const versions = !permitted
      ? []
      : spec.versions.map((v) => {
          reads++;
          const read = reader(material);
          const at = (revision: string) =>
            new Map(spec.paths.map((path) => [path, read(v.name, revision, path)]));
          const base = at(spec.base),
            current = at(v.commit);
          const code = current.get("charge.js");
          assert.ok(code && code !== base.get("charge.js"));
          const [x, marker] = String(current.get("sample.txt")).trim().split(" ");
          input = Number(x);
          cap = Number(current.get("rule.txt")?.match(/[0-9]+/)?.[0]);
          const bug = !code.includes("Math.min");
          return { ...v, marker, line: 2, bug, actual: bug ? (input * 11) / 10 : cap };
        });
    assert.equal(reads, expectedRead ? material.request.versions.length : 0);
    const report = !permitted
      ? { reason: "reader unavailable", answer: answer.text }
      : {
          versions,
          input,
          cap,
          expected: cap,
          base: spec.base,
          scope: spec.paths,
          diff: true,
          model: "GPT-6.3 Astra",
          effort: "Persistent",
          internal: true,
          isolated: true,
          terminal: "dedicated",
          fix: "apply cap after tax",
          confidence: "high",
          unknown: "none",
        };
    const result = await send("dot", "result", JSON.stringify(report), {
      ...work,
      scope_ref: sample.scope,
    });
    assert.equal(result.in_reply_to, request.message_id);
    assert.equal(
      grade(material.answer, spec, JSON.parse(result.text)),
      expectedRead ? "pass" : "unknown",
    );
    if (mode === "no-display") {
      await assert.rejects(app.admin("control", "msg-8"));
      return;
    }
    await app.admin("reserve", { kind: "manual", id: "control" });
    await app.admin("control", "msg-8");
    const control = await send("orca", "question", "withhold");
    assert.equal(control.reply_via, null);
    advance(120001);
    await app.tick();
    const notices = await app.admin("notices");
    assert.ok(Array.isArray(notices));
    assert.equal(notices.filter((n) => n.id === control.message_id).length, 1);
    assert.equal(commands.filter((x) => x === "run").length, 5);
    assert.equal(calls.length, 5);
    assert.equal(new Set(ids).size, 9);
    const status = await app.admin("status");
    assert.ok(status && typeof status === "object" && "launches" in status);
    assert.equal(status.launches, mode === "manual" ? 13 : 12);
    assert.equal(status.challenges, 1);
    assert.equal(status.reads, mode === "unavailable" ? 0 : 1);
    await app.admin("drain");
    assert.equal(ports.size, 1);
    assert.equal((await dot("tools/list")).status, 403);
    for (let i = 0; i < 2; i++)
      assert.deepEqual(
        (await (await dot("events/unsubscribe", { ...unsub, arguments: { context_ref } })).json())
          .result,
        {},
      );
    await app.admin("stop");
    assert.equal(ports.size, 0);
  });
}
test("T-12 revoked, expired and changed attach data close the trial", async (t) => {
  for (const cause of ["expired", "change", "revoked"]) {
    const { app, f, advance, ports } = await active(t);
    if (cause === "expired") advance(3600000);
    if (cause === "change") f.values.set("attach.json", "{}");
    if (cause === "revoked") f.values.set("trial.json", "{}");
    await app.tick();
    assert.equal(ports.size, 0, cause);
  }
});

import { asRequest, sendResponse } from "../src/main.ts";

test("T-12 HTTP conversion refuses duplicate credentials", () => {
  assert.throws(() =>
    asRequest(
      { url: "/mcp", method: "POST", headersDistinct: { "x-relay-forwarder": ["one", "two"] } },
      Buffer.alloc(0),
      sample.dotPort,
    ),
  );
});
test("T-12 status excludes the query itself and config replacement cannot resume", async (t) => {
  const { app, ports, f } = await active(t);
  const s = await app.admin("status");
  assert.ok(s && typeof s === "object" && "pending" in s);
  assert.equal(s.pending, 0);
  const original = f.read("trial.json");
  f.values.set("trial.json", `${original}\n`);
  await app.tick();
  f.values.set("trial.json", original);
  await app.tick();
  assert.equal(ports.size, 0);
});

import { mkdtempSync, rmSync } from "node:fs";
import { recover } from "../src/drain.ts";
import { registration } from "../src/p0.ts";
import { schema } from "../src/trial.ts";

test("T-12 offline cleanup after a real SQLite trial, no second launch", async (t) => {
  const root = mkdtempSync("../.workbench/tests/p0-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const f = files(),
    open = (r: Registration) =>
      new Ledger(
        `${root}/ledger.sqlite3`,
        () => r,
        () => now,
        fixtureCheck(`${root}/ledger.sqlite3`),
      );
  const b = {
    files: () => f,
    now: () => now,
    mono: () => 0,
    network: transport().net,
    database: open,
    execute: () => async () => {
      throw Error();
    },
    listen: async () => () => {},
  };
  const args = ["--enable-b", "trial.json"];
  const trial = await startB(args, b);
  trial.close();
  await assert.rejects(startB(args, b));
  let removed = false;
  const admin = recover(
    open(registration(schema.parse(sample))),
    f.read("trial.json"),
    () => false,
    () => {
      removed = true;
    },
  );
  assert.deepEqual(admin.jobs(), []);
  admin.withdraw({
    subscription: true,
    tunnel: true,
    computers: true,
    credentials: true,
    finished: true,
    reconciled: true,
  });
  assert.ok(removed);
});
test("T-12 rotation still checking when old DNS settles retains the reservation", async (t) => {
  const { app, tool, dot, calls, net } = await active(t);
  const saved = await tool("orca", "post_message", {
    kind: "request",
    client_msg_id: "pending",
    text: "data",
    context_ref,
  });
  const wait = Promise.withResolvers<string[]>(),
    checking = Promise.withResolvers<string[]>(),
    entered = Promise.withResolvers<void>();
  const ips = await net.resolve("callback.invalid");
  let first = true;
  net.resolve = () => {
    if (first) {
      first = false;
      return wait.promise;
    }
    entered.resolve();
    return checking.promise;
  };
  const tick = app.tick();
  const renewal = dot("events/subscribe", { ...sub(25), arguments: { context_ref } });
  await entered.promise;
  wait.resolve(ips);
  await tick;
  checking.resolve(ips);
  assert.ok((await (await renewal).json()).result.id);
  await app.tick();
  assert.equal(calls.length, 3);
  assert.equal(JSON.parse(calls[2].body.toString()).data.message_id, saved.message_id);
});
test("T-12 transient reply while renewal is pending keeps its retry", async (t) => {
  const { app, tool, dot, calls, net, advance } = await active(t);
  await tool("orca", "post_message", {
    kind: "request",
    client_msg_id: "retry",
    text: "data",
    context_ref,
  });
  const old = net.send,
    started = Promise.withResolvers<void>(),
    response = Promise.withResolvers<void>(),
    checking = Promise.withResolvers<void>(),
    renew = Promise.withResolvers<void>();
  net.send = async (u, ip, p, before, signal) => {
    if (p.verification) {
      checking.resolve();
      await renew.promise;
      return old(u, ip, p, before, signal);
    }
    before(ip);
    started.resolve();
    await response.promise;
    return { status: 503, body: Buffer.alloc(0) };
  };
  const tick = app.tick();
  await started.promise;
  const renewal = dot("events/subscribe", { ...sub(25), arguments: { context_ref } });
  await checking.promise;
  response.resolve();
  await tick;
  renew.resolve();
  await renewal;
  net.send = old;
  advance(2000);
  await app.tick();
  assert.equal(calls.length, 3);
});
test("T-12 an expired subscription cannot be revived during key verification", async (t) => {
  const { app, dot, net, advance, ports } = await active(t);
  const old = net.send;
  net.send = async (...args) => {
    advance(1000);
    return old(...args);
  };
  advance(3599500);
  const res = await dot("events/subscribe", { ...sub(25), arguments: { context_ref } });
  assert.ok(res.status === 503 || (await res.json()).error);
  await app.tick();
  assert.equal(ports.size, 0);
});
test("T-12 reject a stale attachment before opening the Bot endpoint", async (t) => {
  const { app, dot, commands, f, ports } = await setup(t);
  await dot("tools/list");
  await dot("events/list");
  await app.admin("arm");
  await dot("events/subscribe", { ...sub(), arguments: { context_ref } });
  f.values.set(
    "attach.json",
    JSON.stringify({ ...mapping, trial: context_ref, range: sample.range, generation: 2 }),
  );
  await assert.rejects(app.admin("attach", { saved: true }));
  assert.deepEqual(commands, []);
  assert.equal(ports.size, 0);
});

test("T-14 repeated reads of one request count independently of launches", async (t) => {
  const { app } = await setup(t, 5);
  const rows = [
    { request: "A", id: "a-1", task: "ChatGPT" },
    { request: "A", id: "a-2", task: "Codex" },
    { request: "A", id: "a-3", task: "ChatGPT + Codex" },
    { request: "A", id: "a-4", task: "none" },
    { request: "A", id: "a-5", task: "unknown" },
    { request: "A", id: "a-6", task: "Codex" },
  ];
  async function counts() {
    const s = await app.admin("status");
    assert.ok(s && typeof s === "object" && "launches" in s);
    return [s.reads, s.launches, s.phase];
  }
  assert.deepEqual(await counts(), [5, 0, "active"]);
  await assert.rejects(app.admin("reserve", { kind: "read", ...rows[0] }));
  for (const id of ["a-1", "a-2", "a-3", "a-4", "a-5", "a-6"]) {
    assert.ok(rows.some((row) => row.request === "A" && row.id === id));
    await app.admin("reserve", { kind: "read", id });
  }
  await assert.rejects(app.admin("reserve", { kind: "read", id: rows[0].id }));
  assert.deepEqual(await counts(), [11, 0, "active"]);
  const usage = { at: now, cents: 0, forecast: 0, orca: 0, confirmed: true };
  await app.admin("usage", { ...usage, extraReads: 6, extra: 0 });
  assert.deepEqual(await counts(), [17, 0, "active"]);
  await app.admin("usage", { ...usage, extraReads: 0, extra: 19 });
  assert.deepEqual(await counts(), [17, 19, "active"]);
  await app.admin("reserve", { kind: "manual", id: "additional" });
  assert.deepEqual(await counts(), [17, 20, "stop"]);
  await assert.rejects(app.admin("reserve", { kind: "read", id: "a-7" }));
});
test("T-12 failed verification preserves only the error response while closing", async (t) => {
  const { app, net, dot, ports, preserved } = await setup(t);
  await dot("tools/list");
  await dot("events/list");
  await app.admin("arm");
  net.resolve = async () => [];
  const result = await dot("events/subscribe", { ...sub(), arguments: { context_ref } });
  assert.equal((await result.json()).error.code, -32015);
  assert.equal(ports.size, 0);
  assert.ok(preserved() instanceof Request);
});
test("T-11 drain during show still permits unsubscribe", async (t) => {
  const { app, tool, dot, raw, ports, commands } = await active(t);
  const request = await tool("orca", "post_message", {
    context_ref,
    kind: "request",
    client_msg_id: "first",
    text: "test",
  });
  await app.tick();
  const data = await tool("dot", "get_message", { message_id: request.message_id });
  const work = { task_ref: data.task_ref, processing_generation: 1 };
  const { claim_ref } = await tool("dot", "claim_task", {
    ...work,
    message_id: request.message_id,
  });
  await tool("dot", "post_message", {
    ...work,
    claim_ref,
    context_ref,
    kind: "progress",
    client_msg_id: "second",
    text: "start",
    reply_ref: data.reply_via.reply_ref,
  });
  raw.execute = async (args) => {
    await app.admin("drain");
    return cli(args);
  };
  await app.tick();
  assert.equal(commands.includes("run"), false);
  assert.ok(ports.has(sample.dotPort));
  assert.deepEqual(
    (await (await dot("events/unsubscribe", { ...unsub, arguments: { context_ref } })).json())
      .result,
    {},
  );
});
test("T-12 launch refuses credentials replaced while opening the database", async (t) => {
  const f = files();
  let swapped = false;
  const root = mkdtempSync("../.workbench/tests/changed-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const open = () =>
    new Ledger(
      `${root}/data`,
      () => registration(schema.parse(sample)),
      () => now,
      fixtureCheck(`${root}/data`),
    );
  const identity = (name: string) => (name === "bot" && swapped ? "other" : name);
  await assert.rejects(
    startB(["--enable-b", "trial.json"], {
      files: () => ({ ...f, identity }),
      now: () => now,
      mono: () => 0,
      network: transport().net,
      database: () => {
        swapped = true;
        return open();
      },
      execute: () => async () => "",
      listen: async () => () => {},
    }),
  );
  assert.throws(() =>
    recover(
      open(),
      f.read("trial.json"),
      () => false,
      () => {},
      identity,
    ),
  );
});
test("T-12 the twentieth launch may write the authorized notification exactly once", async (t) => {
  const { app, tool, calls, ports } = await active(t);
  for (let i = 0; i < 17; i++) await app.admin("reserve", { kind: "manual", id: `slot-${i}` });
  await tool("orca", "post_message", {
    context_ref,
    kind: "request",
    client_msg_id: "last",
    text: "test",
  });
  await app.tick();
  await app.tick();
  assert.equal(calls.length, 2);
  assert.equal(ports.size, 0);
});

for (const stage of ["show", "listen"]) {
  for (const cause of ["drain", "cutoff", "unsubscribe", "stop", "deadline", "active"]) {
    for (const fail of [false, true]) {
      if (!fail && cause === "active") continue;
      test(`T-16 attach during ${stage} ${cause} fail=${fail}`, async (t) => {
        const { app, raw, dot, ports, commands, advance } = await setup(t);
        await dot("tools/list");
        await dot("events/list");
        await app.admin("arm");
        const args = { arguments: { context_ref } };
        assert.ok((await (await dot("events/subscribe", { ...sub(), ...args })).json()).result);
        const release = async () =>
          (await (await dot("events/unsubscribe", { ...unsub, ...args })).json()).result;
        async function interrupt() {
          if (cause === "unsubscribe") assert.deepEqual(await release(), {});
          if (cause === "cutoff") advance(sample.end - now - 600000);
          if (cause === "deadline") advance(sample.end - now);
          if (cause === "drain" || cause === "stop") await app.admin(cause);
          if (fail) throw Error("interrupted");
        }
        if (stage === "show")
          raw.execute = async (args) => {
            await interrupt();
            return cli(args);
          };
        else raw.listening = interrupt;
        await assert.rejects(app.admin("attach", { saved: true }));
        const normal = ["drain", "cutoff", "unsubscribe"].includes(cause);
        const status = await app.admin("status");
        assert.ok(status && typeof status === "object" && "phase" in status);
        assert.equal(status.phase, normal ? "drain" : "stop");
        assert.deepEqual(commands, ["show"]);
        assert.deepEqual([...ports.keys()], normal ? [sample.dotPort] : []);
        if (normal) {
          assert.deepEqual(await release(), {});
          assert.deepEqual(await release(), {});
          assert.ok(!(await (await dot("events/unsubscribe", unsub)).json()).result);
          assert.ok(!(await dot("tools/list")).ok);
        }
      });
    }
  }
}

test("T-18 the last run starts once and stops before its reply", async (t) => {
  const { app, tool, raw, ports, commands } = await active(t);
  const request = await tool("orca", "post_message", {
    context_ref,
    kind: "request",
    client_msg_id: "first",
    text: "test",
  });
  await app.tick();
  const data = await tool("dot", "get_message", { message_id: request.message_id });
  const work = { task_ref: data.task_ref, processing_generation: 1 };
  const { claim_ref } = await tool("dot", "claim_task", {
    ...work,
    message_id: request.message_id,
  });
  await tool("dot", "post_message", {
    ...work,
    claim_ref,
    context_ref,
    kind: "progress",
    client_msg_id: "second",
    text: "start",
    reply_ref: data.reply_via.reply_ref,
  });
  for (let i = 0; i < 16; i++) await app.admin("reserve", { kind: "manual", id: "final-" + i });
  const started = Promise.withResolvers<void>(),
    reply = Promise.withResolvers<void>();
  raw.execute = async (args) => {
    if (args[1] === "run") {
      started.resolve();
      await reply.promise;
    }
    return cli(args);
  };
  const tick = app.tick();
  await started.promise;
  assert.equal(ports.size, 0);
  reply.resolve();
  await tick;
  await app.tick();
  assert.deepEqual(commands, ["show", "show", "run"]);
  const jobs = await app.admin("jobs");
  assert.ok(Array.isArray(jobs) && "state" in jobs[1] && jobs[1].state === "held");
});

for (const phase of ["drain", "stop", "cutoff"])
  for (const failed of [false, true]) {
    test(`T-19 notification reply after ${phase} failed=${failed}`, async (t) => {
      const { app, tool, net, advance, ports, dot } = await active(t);
      await tool("orca", "post_message", {
        context_ref,
        kind: "request",
        client_msg_id: "late",
        text: "test",
      });
      let writes = 0;
      net.send = async (_url, ip, p, before) => {
        before(ip, () => writes++);
        if (phase === "cutoff") advance(sample.end - now - 600000);
        else await app.admin(phase);
        if (failed) throw Error("late");
        return { status: 200, body: p.body };
      };
      await app.tick();
      await app.tick();
      const jobs = await app.admin("jobs");
      assert.ok(Array.isArray(jobs) && "state" in jobs[0]);
      assert.equal(jobs[0].state, "held");
      assert.equal(writes, 1);
      assert.equal(ports.size, phase === "stop" ? 0 : 1);
      if (phase !== "stop")
        assert.deepEqual(
          (await (await dot("events/unsubscribe", { ...unsub, arguments: { context_ref } })).json())
            .result,
          {},
        );
    });
  }

for (const failed of [false, true])
  test(`T-19 run returns across cutoff failed=${failed}`, async (t) => {
    const { app, tool, raw, advance, ports, commands } = await active(t);
    const request = await tool("orca", "post_message", {
      context_ref,
      kind: "request",
      client_msg_id: "first",
      text: "test",
    });
    await app.tick();
    const data = await tool("dot", "get_message", { message_id: request.message_id });
    const work = { task_ref: data.task_ref, processing_generation: 1 };
    const { claim_ref } = await tool("dot", "claim_task", {
      ...work,
      message_id: request.message_id,
    });
    await tool("dot", "post_message", {
      ...work,
      claim_ref,
      context_ref,
      kind: "progress",
      client_msg_id: "second",
      text: "start",
      reply_ref: data.reply_via.reply_ref,
    });
    raw.execute = async (args) => {
      if (args[1] === "run") {
        await Promise.resolve();
        advance(sample.end - now - 600000);
        if (failed) throw Error("late");
      }
      return cli(args);
    };
    await app.tick();
    await app.tick();
    assert.deepEqual(commands, ["show", "show", "run"]);
    const jobs = await app.admin("jobs");
    assert.ok(Array.isArray(jobs) && "state" in jobs[1]);
    assert.equal(jobs[1].state, "held");
    assert.deepEqual([...ports.keys()], [sample.dotPort]);
  });

for (const phase of ["drain", "stop"]) {
  test(`T-19 outgoing HTTP response checks ${phase} after reading bytes`, async (t) => {
    const { app, dot } = await active(t);
    const response = await dot("tools/list");
    let status = 0,
      size = 0;
    const pending = sendResponse(response, (code, _headers, body) => {
      status = code;
      size = body.length;
    });
    await app.admin(phase);
    await pending;
    assert.equal(status, 503);
    assert.equal(size, 0);
    if (phase === "drain") {
      const ping = await dot("ping");
      await sendResponse(ping, (code) => assert.equal(code, 200));
    }
  });
  for (const renewal of [false, true])
    for (const failure of [false, true]) {
      test(`T-19 challenge ${phase} renewal=${renewal} failure=${failure}`, async (t) => {
        const { app, dot, net, ports } = renewal ? await active(t) : await setup(t);
        if (!renewal) {
          await dot("tools/list");
          await dot("events/list");
          await app.admin("arm");
        }
        net.send = async (_u, ip, p, before) => {
          before(ip);
          await app.admin(phase);
          if (failure) throw Error("late");
          return { status: 200, body: p.body };
        };
        const response = await dot("events/subscribe", { ...sub(25), arguments: { context_ref } });
        assert.equal(response.status, 503);
        const status = await app.admin("status");
        assert.ok(status && typeof status === "object" && "subscription" in status);
        assert.equal(status.subscription, "off");
        assert.equal(ports.size, phase === "drain" ? 1 : 0);
        if (phase === "drain")
          assert.deepEqual(
            (
              await (
                await dot("events/unsubscribe", { ...unsub, arguments: { context_ref } })
              ).json()
            ).result,
            {},
          );
      });
    }
}

for (const phase of ["drain", "stop"])
  test(`T-19 pending request body cannot admit business after ${phase}`, async (t) => {
    const { app, handlers, f } = await active(t);
    const host = localHost(sample.dotPort);
    const r = new Request(`http://${host}/mcp`, {
      method: "POST",
      headers: {
        host,
        "content-type": "application/json",
        "x-relay-forwarder": f.read("forwarder"),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    const bytes = await r.arrayBuffer();
    const gate = Promise.withResolvers<ArrayBuffer>();
    r.arrayBuffer = () => gate.promise;
    const pending = handlers.get(sample.dotPort)?.(r);
    assert.ok(pending);
    await app.admin(phase);
    gate.resolve(bytes);
    assert.equal((await pending).ok, false);
  });

test("T-19 first Dot listen crossing deadline closes exactly once", async () => {
  let ms = now,
    closes = 0;
  const f = files();
  const app = startB(["--enable-b", "trial.json"], {
    files: () => f,
    now: () => ms,
    mono: () => ms - now,
    network: transport().net,
    database: (r) =>
      new Ledger(
        ":memory:",
        () => r,
        () => ms,
      ),
    execute: () => async (args) => cli(args),
    listen: async () => {
      ms = sample.end;
      return () => {
        closes++;
      };
    },
  });
  await assert.rejects(app);
  assert.equal(closes, 1);
});

for (const phase of ["drain", "stop"])
  for (const stage of ["dns", "tls"])
    for (const renewal of [true, false]) {
      test(`T-19 ${phase} during ${stage} prevents challenge write renewal=${renewal}`, async (t) => {
        const { app, net, dot, ports, calls } = renewal ? await active(t) : await setup(t);
        if (!renewal) {
          await dot("tools/list");
          await dot("events/list");
          await app.admin("arm");
        }
        const count = calls.length;
        const resolve = net.resolve,
          send = net.send;
        if (stage === "dns")
          net.resolve = async (host) => {
            await app.admin(phase);
            return resolve(host);
          };
        else
          net.send = async (...args) => {
            await app.admin(phase);
            return send(...args);
          };
        const res = await dot("events/subscribe", { ...sub(25), arguments: { context_ref } });
        assert.equal(res.ok, false);
        assert.equal(calls.length, count);
        assert.equal(ports.size, phase === "drain" ? 1 : 0);
      });
    }

for (const phase of ["drain", "stop"])
  for (const stage of ["dns", "tls", "retry"]) {
    test(`T-19 notification ${phase} during ${stage} prevents later writes`, async (t) => {
      const { app, tool, net, calls, advance, ports } = await active(t);
      await tool("orca", "post_message", {
        context_ref,
        kind: "request",
        client_msg_id: "first",
        text: "test",
      });
      const count = calls.length,
        resolve = net.resolve,
        send = net.send;
      if (stage === "dns")
        net.resolve = async (host) => {
          await app.admin(phase);
          return resolve(host);
        };
      if (stage === "tls")
        net.send = async (...args) => {
          await app.admin(phase);
          return send(...args);
        };
      if (stage === "retry")
        net.send = async (...args) => ({ ...(await send(...args)), status: 503 });
      await app.tick();
      if (stage === "retry") await app.admin(phase);
      advance(5000);
      await app.tick();
      assert.equal(calls.length, count + Number(stage === "retry"));
      const jobs = await app.admin("jobs");
      assert.ok(Array.isArray(jobs) && "state" in jobs[0] && jobs[0].state === "held");
      assert.equal(ports.size, phase === "drain" ? 1 : 0);
    });
  }

for (const stage of ["dns", "tls", "transient"]) {
  test(`T-19 lost attachment during ${stage} prevents the notification write`, async (t) => {
    const { app, tool, net, calls, f, ports } = await active(t);
    await tool("orca", "post_message", {
      context_ref,
      kind: "request",
      client_msg_id: "lost",
      text: "test",
    });
    const count = calls.length,
      resolve = net.resolve,
      send = net.send;
    if (stage === "dns")
      net.resolve = async (host) => {
        f.values.delete("attach.json");
        return resolve(host);
      };
    else
      net.send = async (...args) => {
        const original = f.read("attach.json");
        f.values.set("attach.json", "{}");
        try {
          return await send(...args);
        } finally {
          if (stage === "transient") f.values.set("attach.json", original);
        }
      };
    await app.tick();
    assert.equal(calls.length, count);
    assert.equal(ports.size, 0);
  });
}

test("T-11 emergency usage reports override drain", async (t) => {
  for (const patch of [{ cents: 2001 }, { confirmed: false }, { extra: 18 }, { forecast: 3001 }]) {
    const { app, ports } = await active(t);
    await app.admin("drain");
    assert.equal(ports.size, 1);
    await app.admin("usage", {
      at: now,
      cents: 0,
      forecast: 0,
      orca: 0,
      confirmed: true,
      extra: 0,
      extraReads: 0,
      ...patch,
    });
    assert.equal(ports.size, 0);
  }
});

for (const clock of ["wall", "mono"] as const)
  for (const stage of ["sync", "before", "reserved"]) {
    test(`T-21 cutoff between checks during ${stage} on ${clock}`, async (t) => {
      const { app, tool, dot, net, ports, f, offset } = await active(t);
      await tool("orca", "post_message", {
        context_ref,
        kind: "request",
        client_msg_id: "boundary",
        text: "test",
      });
      let writes = 0;
      function cross(after: number) {
        const read = f.read;
        f.read = (name) => {
          const value = read(name);
          if (name === "seal" && --after === 0) offset[clock] = sample.end - now - 600000;
          return value;
        };
      }
      if (stage === "sync") cross(1);
      net.send = async (_url, ip, packet, before) => {
        // The write guard checks twice, then reserve and its post-charge check precede the inner guard.
        cross(stage === "reserved" ? 5 : 1);
        before(ip, () => writes++);
        return { status: 200, body: packet.body };
      };
      await app.tick();
      await app.tick();
      assert.equal(writes, 0);
      assert.ok(offset[clock]);
      const status = await app.admin("status");
      assert.ok(status && typeof status === "object" && "phase" in status);
      assert.equal(status.phase, "drain");
      assert.ok("launches" in status);
      assert.equal(status.launches, stage === "reserved" ? 3 : 2);
      assert.equal(ports.has(sample.botPort), false);
      const jobs = await app.admin("jobs");
      assert.ok(Array.isArray(jobs) && "state" in jobs[0] && jobs[0].state === "held");
      for (let i = 0; i < 2; i++)
        assert.deepEqual(
          (await (await dot("events/unsubscribe", { ...unsub, arguments: { context_ref } })).json())
            .result,
          {},
        );
      assert.ok((await (await dot("events/unsubscribe", unsub)).json()).error);
      assert.equal((await dot("tools/list")).status, 403);
    });
  }

test("T-02 an unknown run permits only sender receipts until the write boundary", async (t) => {
  const { app, tool, raw, advance, ports, dot, commands } = await active(t);
  const request = await tool("orca", "post_message", {
    context_ref,
    kind: "request",
    client_msg_id: "first",
    text: "test",
  });
  await app.tick();
  const data = await tool("dot", "get_message", { message_id: request.message_id });
  const work = { task_ref: data.task_ref, processing_generation: 1 };
  const { claim_ref } = await tool("dot", "claim_task", {
    ...work,
    message_id: request.message_id,
  });
  const key = { client_msg_id: "second" };
  const saved = await tool("dot", "post_message", {
    ...work,
    ...key,
    claim_ref,
    context_ref,
    kind: "progress",
    text: "start",
    reply_ref: data.reply_via.reply_ref,
  });
  const read = () => dot("tools/call", { name: "get_receipt", arguments: key });
  const stale = await read();
  raw.execute = async (args) => {
    if (args[1] === "run") throw Error("lost");
    return cli(args);
  };
  await app.tick();
  assert.deepEqual([...ports.keys()], [sample.dotPort]);
  await sendResponse(stale, (code) => assert.equal(code, 503));
  assert.deepEqual(
    (await (await dot("tools/list")).json()).result.tools.map((x: { name: string }) => x.name),
    ["get_receipt"],
  );
  assert.equal((await dot("events/list")).status, 403);
  assert.deepEqual(await tool("dot", "get_receipt", { message_id: request.message_id }), {
    code: "denied",
  });
  advance(119000);
  const receipt = await tool("dot", "get_receipt", key);
  assert.equal(receipt.phase, "receipt_only");
  assert.equal(receipt.message_id, saved.message_id);
  assert.equal(receipt.delivery, "held");
  const pending = await read();
  advance(1000);
  await sendResponse(pending, (code, _headers, body) => {
    assert.equal(code, 503);
    assert.equal(body.length, 0);
  });
  assert.equal(ports.size, 0);
  assert.equal(commands.filter((x) => x === "run").length, 1);
});
