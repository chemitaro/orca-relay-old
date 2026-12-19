import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Raw } from "./automation.ts";
import { localHost } from "./bridge.ts";
import { checkCapabilities } from "./capabilities.ts";
import { directCases } from "./case.ts";
import { directDelivery } from "./display.ts";
import { lifecycle } from "./drain.ts";
import { deliver } from "./event.ts";
import { check, Ledger, opaque } from "./ledger.ts";
import { directBudget, trialWindow } from "./limits.ts";
import { handle } from "./mcp.ts";
import { monitor } from "./monitor.ts";
import { observations, type RecordEvent } from "./observe.ts";
import { guardReply, registration } from "./p0.ts";
import { readReceipt, receiptJournal, receiptResult, unavailable } from "./receipt.ts";
import { receiverPort } from "./receiver.ts";
import { dailyTools } from "./references.ts";
import { OwnershipFailure, openResident, ResidentExit, supervise } from "./resident.ts";
import { sender } from "./sender.ts";
import { invokeTool } from "./service.ts";
import { directTarget, uniqueJson } from "./target.ts";
import { databaseFiles, type Files, prepareDirect } from "./trial.ts";
import { type Network, TrialSubscriptions } from "./webhook.ts";

async function runtimeReady(execute: Raw, runtimeId: string, valid: () => boolean) {
  check(valid());
  const help = await execute(["status", "--help"]);
  check(valid() && help.isWellFormed() && Buffer.byteLength(help) <= 65536);
  const usage = help.split(/\r?\n/).filter((line) => line.startsWith("Usage:"));
  check(usage.length === 1 && usage[0] === "Usage: orca status [--json]");
  const response = uniqueJson(await execute(["status", "--json"]));
  check(valid());
  const target = z.strictObject({ kind: z.literal("local") });
  const base = { id: z.literal("local-status"), ok: z.literal(true) };
  const down = z.literal("not_running");
  if (
    z
      .strictObject({
        ...base,
        result: z.strictObject({
          target,
          app: z.strictObject({ running: z.literal(false), pid: z.null() }),
          runtime: z.strictObject({
            state: down,
            reachable: z.literal(false),
            runtimeId: z.null(),
          }),
          graph: z.strictObject({ state: down }),
        }),
        _meta: z.strictObject({ runtimeId: z.literal("none") }),
      })
      .safeParse(response).success
  )
    return false;
  const ready = z.literal("ready"),
    id = z.literal(runtimeId);
  z.object({
    ...base,
    result: z.object({
      target,
      app: z.object({ running: z.literal(true), pid: z.int().positive() }),
      runtime: z.object({ state: ready, reachable: z.literal(true), runtimeId: id }),
      graph: z.object({ state: ready }),
    }),
    _meta: z.object({ runtimeId: id }),
  }).parse(response);
  return true;
}
type Close = () => void | Promise<void>;
type Boundary = {
  control?: Parameters<typeof openResident>[4];
  alive?: (pid: number) => boolean;
  launch?: Parameters<typeof supervise>[3];
  files: Files;
  file: string;
  now: () => number;
  mono: () => number;
  execute: Raw;
  network: Network;
  listen: (port: number, handler: (r: Request) => Promise<Response>) => Promise<Close>;
};
export async function startDirect(mode: string, b: Boundary) {
  const { files } = b;
  const wall = b.now(),
    origin = b.mono();
  let lastMono = origin;
  let last = wall,
    backward = false;
  function now() {
    const current = b.now();
    const mono = b.mono();
    if (current < last || mono < lastMono) backward = true;
    lastMono = mono;
    last = current;
    return Math.max(current, wall + mono - origin);
  }
  const execute: Raw = (args) => b.execute(args);
  const resume = mode === "--serve-b";
  const trial = prepareDirect(files, now(), resume),
    { config: c, mapping: m } = trial;
  check(
    files.identity &&
      (c.profile === "trial" ? mode === "--enable-b" : resume || mode === "--init-b"),
  );
  const identity = files.identity;
  const names = ["trial.json", "attach.json", "forwarder", "bot", "receiver", "seal"];
  const ids = new Map(names.map((name) => [name, identity(name)]));
  let record: RecordEvent = () => {};
  function unchanged() {
    const start = b.mono();
    const ok =
      files.executableHash?.(c.executable) === c.executableHash &&
      Array.from(ids).every(([name, id]) => identity(name) === id) &&
      !backward;
    record("hash", ok, b.mono() - start);
    return ok;
  }
  const r = registration(c);
  let resident: ReturnType<typeof openResident>;
  if (c.profile === "daily") {
    check(b.control && b.alive && b.launch);
    resident = openResident(b.file, trial, files, r, b.control, b.alive, now, !resume, resume);
    if (!resume) return;
    check(resident);
  } else await checkCapabilities(m, execute, () => unchanged() && files.fresh() && now() < c.due);
  const state = resident?.state;
  const db = resident?.db ?? new Ledger(b.file, () => r, now, undefined, undefined, c.profile);
  const log = state ? observations(db.sql, b.now, b.mono) : undefined;
  if (log) record = log.record;
  function release() {
    log?.flush();
    db.close();
  }
  function owner() {
    const start = b.mono();
    let ok = false;
    try {
      ok = !!state?.monitorOwner();
      return ok;
    } catch (error) {
      if (error instanceof OwnershipFailure) return false;
      throw error;
    } finally {
      record("owner", ok, b.mono() - start);
    }
  }
  let closeBot: Close | undefined, closeDot: Close | undefined;
  const closingPorts = new Set<Promise<void>>();
  let portFailure = false;
  function closePort(close?: Close) {
    if (!close) return;
    try {
      const end = close();
      if (end) {
        const wait = end
          .catch(() => {
            portFailure = true;
          })
          .finally(() => closingPorts.delete(wait));
        closingPorts.add(wait);
      }
    } catch {
      portFailure = true;
    }
  }
  async function portsClosed() {
    await Promise.all(closingPorts);
    check(!portFailure && !closeDot && !closeBot);
  }
  function detach() {
    const close = closeBot;
    closeBot = undefined;
    closePort(close);
  }
  function disconnect() {
    const close = closeDot;
    closeDot = undefined;
    closePort(close);
  }
  let interrupt: (cause: string) => boolean = () => false;
  const supervisor =
    state && b.launch
      ? supervise(
          state,
          now,
          () => {
            detach();
            disconnect();
          },
          b.launch,
          record,
          b.mono,
          (cause) => interrupt(cause),
        )
      : undefined;
  try {
    const life = lifecycle(db, trial.raw, detach, disconnect, identity, resume);
    if (!resume) life.claimAttachment(identity("attach.json"));
    const trace = receiptJournal(db, resume ? () => stop("renewal_failed") : undefined);
    let renewal:
      | {
          trace: ReturnType<typeof trace>;
          stage: string;
          reason: string;
          failure?: () => "deadline" | "conflict" | undefined;
        }
      | undefined;
    interrupt = (cause) => {
      if (!renewal) return false;
      renewal.reason = cause;
      stop("supervisor");
      return true;
    };
    function transition(reason: string) {
      db.sql
        .prepare("INSERT INTO transitions(kind,stage,reason,operation) VALUES('phase',?,?,?)")
        .run(life.state(), reason, renewal?.trace.operation ?? null);
    }
    const quota = directBudget(db, c, b.mono, () => unchanged() && (!state || owner()), resume);
    const daily = resume ? dailyTools(db, Buffer.from(trial.seal, "base64")) : undefined;
    const ready = () => !supervisor || supervisor.ready();
    const window = trialWindow(db, c);
    let tools = false,
      events = false,
      attaching = false,
      closing = false,
      pending = 0,
      released = false;
    let reserved: symbol | undefined;
    const authorized = (slot = reserved) =>
      !closing && life.state() === "active" && quota.state(slot) === "active";
    const active = (slot = reserved) => ready() && authorized(slot);
    let retry = false;
    function reserve<T>(id: string, kind: "run" | "post" | "retry", action: () => T) {
      return quota.reserve(id, kind, (slot) => {
        reserved = slot;
        try {
          return action();
        } finally {
          reserved = undefined;
        }
      });
    }
    const h = new TrialSubscriptions(
      db,
      Buffer.from(trial.seal, "base64"),
      b.network,
      active,
      (write) => reserve(opaque(), retry ? "retry" : "post", () => write(reserved)),
    );
    h.onChallenge = (event) => {
      check(active());
      db.sql.prepare("INSERT INTO reservations VALUES(?,'challenge',?)").run(event, now());
    };
    for (const name of databaseFiles) ids.set(name, identity(name));
    const restored = h.active();
    let first: ReturnType<typeof h.row>;
    let confirmed: ReturnType<typeof h.row> = restored;
    if (h.row()) {
      check(restored && resume);
      h.destination = restored.url;
      check(
        h.identify({
          name: "orca.message.created",
          arguments: { context_ref: r.id },
          delivery: { mode: "webhook", url: restored.url },
        }) === restored.id,
      );
    }
    if (state) {
      state.attempt();
      try {
        const valid = () => {
          if (!state.own() || !unchanged() || quota.state() !== "active") return false;
          if (!restored) return !h.row();
          const current = h.inspectRenewal();
          return (
            current.life === restored.life &&
            current.revision === restored.revision &&
            current.until === restored.until
          );
        };
        if (!(await runtimeReady(execute, m.runtimeId, valid))) {
          check(valid());
          throw new ResidentExit(state.retryable() ? "temporary" : "stopped");
        }
        await checkCapabilities(m, execute, valid);
      } catch (e) {
        if (!(e instanceof ResidentExit)) state.stop();
        throw e;
      }
    }
    function connected() {
      if (!active()) return false;
      const row = h.active();
      return !!row && window(row.until, !!closeBot);
    }
    const enabled = () => !!closeBot && connected() && ready();
    const target = directTarget(
      () => uniqueJson(files.read("attach.json")),
      execute,
      () => connected() && h.row()?.revision,
    );
    // A renewal retains the destination life. The write itself still requires its exact revision.
    const notificationTarget = directTarget(
      () => uniqueJson(files.read("attach.json")),
      execute,
      () => active() && h.row()?.life,
    );
    function ledgerFailure(error: unknown) {
      if (
        !daily ||
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "ERR_SQLITE_ERROR"
      )
        return false;
      if (!("errcode" in error) || typeof error.errcode !== "number") return true;
      // A trigger abort interrupts a required write even though SQLite reports a constraint.
      const SQLITE_CONSTRAINT = 19;
      const SQLITE_CONSTRAINT_TRIGGER = 1811;
      return (
        (error.errcode & 255) !== SQLITE_CONSTRAINT || error.errcode === SQLITE_CONSTRAINT_TRIGGER
      );
    }
    async function business<T>(action: (valid: () => void) => T) {
      // Invalid inputs are ordinary tool errors. A failed target check closes the route.
      let rejected = false;
      try {
        return await target.perform(async (valid) => {
          valid();
          check(enabled());
          try {
            return await action(valid);
          } catch (e) {
            valid();
            rejected = !ledgerFailure(e);
            throw e;
          }
        });
      } catch (e) {
        if (!rejected) stop();
        throw e;
      }
    }
    directCases(db, c.profile, enabled);
    const source = sender(db, c.profile, m, c.tool, execute, enabled);
    const delivery = directDelivery(
      db,
      m,
      c.tool,
      execute,
      target,
      (id, launch) => reserve(id, "run", launch),
      isolate,
    );
    let isolation: { id: string; until: number; mono: number; revision: number } | undefined;
    const only = () => life.state() === "receipt_only";
    function isolate(reason: string, id: string) {
      const row = h.active(),
        msg = db.find("id=?", id);
      if (reason === "mismatch" || !active() || !row || !msg?.task_ref || !db.valid(msg))
        return stop(reason);
      const expires = db.sql
        .prepare("SELECT expires FROM tasks WHERE id=?")
        .get(msg.task_ref)?.expires;
      if (typeof expires !== "number") return stop();
      isolation = {
        id,
        revision: row.revision,
        mono: b.mono() + 120000,
        until: Math.min(now() + 120000, c.due, c.cutoff, row.until, expires),
      };
      life.receiptOnly();
      transition(reason);
    }
    let currentReceiver: ReturnType<typeof receiver> | undefined;
    function receiver() {
      const revision = h.row()?.revision;
      const valid = () => enabled() && revision === h.row()?.revision;
      const port = receiverPort(
        {
          mapping: m,
          connection: c.connection,
          host: localHost(c.botPort),
          bot: trial.bot,
          receiver: trial.receiver,
        },
        now,
        valid,
        source.pendingKey,
        async (op, key, messageId, bind) => {
          if (op === "receipt" && messageId) {
            const msg = db.find("id=?", messageId);
            const latest = db.find("room=? ORDER BY seq DESC LIMIT 1", db.current().conversation);
            check(
              msg?.task_ref &&
                msg.task_ref === latest?.task_ref &&
                (msg.from === "orca" ||
                  db.sql
                    .prepare("SELECT 1 FROM evidence WHERE id=? AND kind='fetch'")
                    .get(messageId)),
            );
            return readReceipt(db, "orca", { message_id: messageId });
          }
          if (op === "receive") {
            try {
              return await delivery.receive(bind);
            } catch (error) {
              if (ledgerFailure(error)) stop();
              throw error;
            }
          }
          check(key);
          if (op === "receipt") return readReceipt(db, "orca", { client_msg_id: key });
          check(!delivery.busy());
          return business((guard) => source.send(key, guard));
        },
      );
      return (req: Request) =>
        track(async () => {
          let permitted = () => true;
          const response = await port(req, (guard) => {
            permitted = guard;
          });
          return guardReply(response, () => valid() && permitted());
        });
    }
    let busy = false;
    async function tick() {
      if (supervisor && !supervisor.closed() && life.state() !== "stop") {
        await supervisor.tick();
        if (supervisor.closed()) return;
        if (restored && tools && events && !closeBot && !attaching && connected()) await attach();
      }
      if (busy || !enabled()) return;
      busy = true;
      try {
        monitor(db);
        await delivery.tick();
        for (const job of db.jobs()) {
          sync();
          if (!enabled()) break;
          if (job.state !== "queued") continue;
          const id = String(job.id),
            msg = db.delivery(id);
          if (!msg) continue;
          if (msg.from === "dot") await delivery.dispatch(id);
          else {
            retry = Number(db.sql.prepare("SELECT n FROM events WHERE id=?").get(id)?.n) > 0;
            await notificationTarget.perform(async (valid) => {
              if (!enabled()) return;
              const revision = h.row()?.revision;
              await deliver(
                h,
                id,
                (slot) => {
                  valid();
                  return active(slot) && (enabled() || h.row()?.revision !== revision);
                },
                sync,
              );
            });
            if (db.sql.prepare("SELECT 1 FROM jobs WHERE id=? AND state='held'").get(id))
              stop("callback_held");
          }
        }
      } catch {
        stop();
      } finally {
        busy = false;
      }
    }
    let disabled = false,
      shutdown: Promise<void> | undefined;
    function disable(draining = false) {
      if (!disabled && state) {
        const current = renewal;
        try {
          state.stop(
            draining,
            current ? () => current.trace.renewal(current.stage, current.reason) : undefined,
          );
        } catch (e) {
          if (current) unavailable();
          throw e;
        }
        disabled = true;
      }
    }
    function safetyFailure() {
      try {
        if (backward) return "clock";
        if (names.some((name) => identity(name) !== ids.get(name))) return "credential";
        if (!unchanged()) return "config";
        if (state && !owner()) return "owner";
        if (now() >= Math.min(c.due, c.cutoff, c.end - 600000)) return "deadline";
      } catch {
        return "unknown";
      }
    }
    function stop(reason = "stop") {
      const changed = life.state() !== "stop";
      if (changed && renewal && reason !== "renewal_failed") {
        renewal.reason =
          reason === "supervisor"
            ? renewal.reason
            : reason === "manual"
              ? "revoked"
              : reason === "subscription_or_deadline"
                ? "deadline"
                : reason === "limit_or_invalid"
                  ? (safetyFailure() ?? "limit")
                  : reason === "attach"
                    ? "target"
                    : "unknown";
      }
      if (changed)
        record(
          "stop",
          reason === "supervisor"
            ? "supervisor"
            : reason === "manual"
              ? "manual"
              : reason === "limit_or_invalid"
                ? "limit"
                : reason === "subscription_or_deadline" || reason === "renewal_failed"
                  ? "subscription"
                  : reason === "attach"
                    ? "attach"
                    : reason === "shutdown"
                      ? "shutdown"
                      : reason === "stop"
                        ? "other"
                        : "delivery",
        );
      try {
        disable();
      } finally {
        quota.stop();
        try {
          life.stop();
          if (changed) transition(reason);
        } finally {
          shutdown ??= supervisor?.close();
        }
      }
    }
    function drain() {
      if (renewal) renewal.reason = safetyFailure() ?? "revoked";
      try {
        disable(true);
      } finally {
        quota.drain();
        life.drain();
        transition("drain");
      }
    }
    function checking(row: NonNullable<ReturnType<typeof h.row>>) {
      const current = h.row();
      return (
        current?.state === "checking" &&
        current.revision === row.revision &&
        current.id === row.id &&
        current.life === row.life &&
        current.until === row.until &&
        current.binding === row.binding &&
        current.box === ""
      );
    }
    function sync() {
      if (closing || life.state() === "stop" || supervisor?.closed()) return;
      now();
      const failure = renewal?.failure?.();
      if (renewal && failure) {
        renewal.reason = failure;
        return stop("renewal_failed");
      }
      const phase = quota.state();
      if (phase === "drain") {
        if (only()) return stop("limit_or_invalid");
        if (life.state() === "active") drain();
        return;
      }
      if (phase !== "active") return stop("limit_or_invalid");
      let row: ReturnType<typeof h.row>;
      try {
        const current = h.row();
        if (
          daily &&
          (first || current?.state === "checking") &&
          !renewal?.failure &&
          (!first || !checking(first) || now() >= first.until)
        )
          return stop("subscription_or_deadline");
        if (
          confirmed &&
          !renewal &&
          (!current || current.life !== confirmed.life || current.revision !== confirmed.revision)
        )
          return stop("subscription_or_deadline");
        if (current?.state === "active" && current.until <= now())
          return stop("subscription_or_deadline");
        row = current?.state === "active" ? h.inspectRenewal() : undefined;
      } catch {
        return stop("subscription_or_deadline");
      }
      try {
        quota.warn(row?.until);
      } catch (error) {
        if (ledgerFailure(error)) stop();
        throw error;
      }
      if (only()) {
        const msg = isolation && db.find("id=?", isolation.id);
        if (
          !isolation ||
          !msg ||
          !db.valid(msg) ||
          !row ||
          row.revision !== isolation.revision ||
          now() >= isolation.until ||
          b.mono() >= isolation.mono
        )
          return stop();
      }
      if (h.expired() || h.row()?.state === "off" || (row && !window(row.until, !!closeBot)))
        stop("subscription_or_deadline");
    }
    async function track<T>(fn: () => Promise<T>, syncAtAdmission = false) {
      check(!closing);
      pending++;
      try {
        if (!syncAtAdmission) sync();
        return await fn();
      } catch (error) {
        if (ledgerFailure(error) && life.state() !== "stop") stop();
        throw error;
      } finally {
        pending--;
        if (closing) {
          if (released && !pending) release();
        } else sync();
      }
    }
    let idleClosed = false;
    let completion: Promise<void> | undefined;
    async function attach(attempt?: string, deadline = b.mono() + 30000) {
      check(!attaching && !closeBot && tools && events);
      if (!state || !supervisor) {
        check(connected());
        attaching = true;
        try {
          await target.perform(async (valid) => {
            currentReceiver = receiver();
            const accept = () =>
              currentReceiver ?? (async () => new Response(null, { status: 503 }));
            const close = await b.listen(
              c.botPort,
              Object.assign((req: Request) => accept()(req), { accept }),
            );
            try {
              valid();
              closeBot = close;
            } catch (e) {
              close();
              throw e;
            }
          });
        } catch (e) {
          stop("attach");
          throw e;
        } finally {
          attaching = false;
        }
        return;
      }
      const row = h.active();
      check(row && authorized() && window(row.until));
      // Once verification starts, loss is sticky even if a late probe succeeds.
      const operation = { started: false, lost: false, fail: () => stop("supervisor") };
      attaching = true;
      supervisor.bind(operation);
      const done = Promise.withResolvers<void>();
      completion = done.promise;
      let finish: ReturnType<typeof state.begin> | undefined;
      let provisional: Close | undefined;
      let ended = false,
        entryDenied = false;
      const timer = setTimeout(
        () => {
          if (finish)
            try {
              stop("attach");
            } catch {
              record("stop", "other");
            }
        },
        Math.max(0, deadline - b.mono()),
      );
      const inspect = () => {
        check(authorized() && tools && events && !closeBot);
        const current = h.active();
        check(
          current &&
            current.life === row.life &&
            current.revision === row.revision &&
            current.id === row.id &&
            current.until === row.until,
        );
        check(
          (ended || supervisor.alive()) && window(row.until) && !backward && b.mono() < deadline,
        );
        if (operation.started && !ended && !supervisor.ready()) supervisor.invalidate();
        check(
          now() <
            Math.min(row.until, c.due, c.cutoff, c.keyUntil, c.approvalUntil, c.end - 600000) &&
            !backward &&
            b.mono() < deadline,
        );
        return row.revision;
      };
      async function join() {
        const start = b.mono();
        while (supervisor?.checking()) await supervisor.checking();
        record("join", !operation.lost, b.mono() - start);
      }
      try {
        finish = state.begin(attempt);
        const fixed = directTarget(
          () => uniqueJson(files.read("attach.json")),
          execute,
          inspect,
          record,
          b.mono,
        );
        const valid = fixed.guard();
        if (supervisor.checking()) await join();
        valid();
        if (!operation.lost && !supervisor.ready()) {
          finish("denied", valid);
          finish = undefined;
          entryDenied = true;
          throw Error("denied");
        }
        operation.started = true;
        await fixed.verify(valid, join);
        valid();
        if (supervisor.checking()) await join();
        valid();
        if (!operation.lost) {
          currentReceiver = receiver();
          const accept = () =>
            published && closeBot === published && currentReceiver
              ? currentReceiver
              : async () => new Response(null, { status: 503 });
          let published: Close | undefined;
          const start = b.mono();
          provisional = await b
            .listen(
              c.botPort,
              Object.assign((req: Request) => accept()(req), { accept }),
            )
            .catch((e) => {
              record("listen", false, b.mono() - start);
              throw e;
            });
          record("listen", true, b.mono() - start);
          valid();
          if (supervisor.checking()) await join();
          valid();
          if (!operation.lost) {
            const commit = b.mono();
            try {
              finish("succeeded", () => {
                valid();
                check(!operation.lost);
              });
              published = closeBot = provisional;
              provisional = undefined;
              finish = undefined;
              record("commit", true, b.mono() - commit);
              return;
            } catch (e) {
              record("commit", false, b.mono() - commit);
              if (!operation.lost) throw e;
            }
          }
        }
        // The lease is still held until both listeners and the owned child have ended.
        const start = b.mono();
        closePort(provisional);
        provisional = undefined;
        await portsClosed();
        valid();
        check(operation.lost && state.idle());
        await supervisor.close();
        ended = true;
        record("close", true, b.mono() - start);
        check(finish);
        finish("idle_closed", () => {
          check(state.idle());
          valid();
        });
        finish = undefined;
        idleClosed = true;
        return { result: "idle_closed" };
      } catch (e) {
        if (!entryDenied) {
          if (operation.lost) record("close", false);
          closePort(provisional);
          try {
            stop("attach");
            if (!finish) throw Error("unknown");
            finish("stopped", () => {});
          } catch {
            throw Error("unknown");
          }
        }
        throw e;
      } finally {
        clearTimeout(timer);
        supervisor.bind(undefined);
        attaching = false;
        done.resolve();
        completion = undefined;
      }
    }
    const observeRenewal = record;
    async function http(
      req: Request,
      startup: boolean,
      prior: ReturnType<typeof h.row>,
      businessAtEntry: boolean,
    ) {
      let record: ReturnType<typeof trace>;
      try {
        record = trace(req);
      } catch (error) {
        if (daily) {
          unavailable();
          // No operation was allocated. Do not attribute this stop to another request.
          renewal = undefined;
          stop("renewal_failed");
        }
        throw error;
      }
      const initial = only(),
        draining = life.state() === "drain";
      const startupAllowed = () => {
        if (!supervisor || !authorized() || prior?.revision !== h.row()?.revision) return false;
        // Check every deadline on the supervisor's clock after the final liveness probe.
        const until = Math.min(c.due, prior?.until ?? Infinity);
        return (supervisor.starting(until) || supervisor.ready(until)) && !backward;
      };
      let startupReply = false;
      let receiptId: string | undefined,
        fetchedId: string | undefined,
        subscription = false,
        replyRevision: number | undefined,
        busyReply = false;
      function rejectBusy(start = false) {
        busyReply = true;
        let stage = "entry";
        try {
          if (start) record.renewal("entry", "start");
          stage = "checking";
          record.renewal("checking", "busy");
        } catch {
          unavailable();
          const previous = renewal;
          renewal = { trace: record, stage, reason: "storage" };
          try {
            stop("renewal_failed");
          } finally {
            renewal = previous;
          }
        }
        return false;
      }
      function permitted() {
        if (startup) {
          sync();
          return startupReply && startupAllowed();
        }
        if (closing || !ready()) return false;
        if (daily && subscription && prior && !busyReply && !renewal && life.state() === "active") {
          const reply = { trace: record, stage: "reply", reason: "storage" };
          renewal = reply;
          try {
            const current = h.row();
            if (
              !confirmed ||
              !current ||
              current.life !== confirmed.life ||
              current.revision !== confirmed.revision
            ) {
              reply.reason = "inactive";
              stop("renewal_failed");
              return false;
            }
            if (current.revision !== (replyRevision ?? prior.revision)) return false;
            if (now() >= current.until) reply.reason = "deadline";
            h.inspectRenewal();
            sync();
          } catch {
            stop("renewal_failed");
            return false;
          } finally {
            renewal = undefined;
          }
        } else sync();
        if (draining) return life.state() === "drain";
        if (initial !== only() || (!initial && !active())) return false;
        if (busyReply) return true;
        if (subscription && replyRevision !== undefined)
          return h.row()?.revision === replyRevision && !!h.active();
        if (subscription && prior && prior.revision === h.row()?.revision) {
          try {
            return h.inspectRenewal().revision === prior.revision;
          } catch {
            stop("renewal_failed");
            return false;
          }
        }
        if (subscription) return !!h.active();
        if (h.row()?.revision !== prior?.revision) return false;
        if (fetchedId) {
          const fetched = db.find("id=?", fetchedId);
          return !!fetched && fetched.from === "orca" && db.valid(fetched) && !!h.active();
        }
        if (!receiptId) return true;
        const msg = db.find("id=?", receiptId);
        return !!msg && msg.from === "dot" && db.valid(msg) && !!h.active();
      }
      const response = await handle(
        "dot",
        { trial, host: localHost(c.dotPort), origin: c.origin },
        req,
        now,
        async (method, args) => {
          if (method === "events/unsubscribe") {
            check(h.row());
            try {
              const out = h.unsubscribe(args);
              if (!draining) stop();
              return out;
            } catch (error) {
              if (ledgerFailure(error)) stop();
              throw error;
            }
          }
          if (only()) check(method === "get_receipt");
          else check(method.startsWith("events/") ? active() : enabled());
          try {
            if (method === "get_receipt") {
              const out = receiptResult(() =>
                daily ? daily.receipt(args, only()) : db.receipt("dot", args),
              );
              if (!("code" in out)) {
                check(db.find("id=?", out.message_id)?.from === "dot");
                receiptId = out.message_id;
                check(permitted());
              }
              record.checked(method, "code" in out ? out.code : "ok");
              return only() ? { ...out, phase: "receipt_only" } : out;
            }
            if (method === "events/subscribe") {
              subscription = true;
              if (!daily) {
                const renew = !!closeBot;
                if (renew) {
                  detach();
                  db.sql.exec("DELETE FROM permissions WHERE used=0");
                }
                try {
                  const response = await h.subscribe(args);
                  if (renew) await attach();
                  replyRevision = h.row()?.revision;
                  return response;
                } catch (error) {
                  if (renew) stop("renewal_failed");
                  throw error;
                }
              }
              if (!prior) {
                check(!confirmed);
                try {
                  const response = await h.subscribe(args, {
                    accepted(row) {
                      first = row;
                    },
                    async verify(guard) {
                      guard();
                    },
                    failure() {},
                    commit() {},
                    committed() {
                      first = undefined;
                    },
                  });
                  confirmed = h.inspectRenewal();
                  replyRevision = h.row()?.revision;
                  return response;
                } catch (error) {
                  if (
                    first ||
                    ledgerFailure(error) ||
                    (error instanceof Error && ledgerFailure(error.cause))
                  )
                    stop("subscription_or_deadline");
                  throw error;
                } finally {
                  first = undefined;
                }
              }
              if (renewal || first) {
                check(prior.state === "checking" && prior.revision === h.row()?.revision);
                rejectBusy(true);
                throw Error("denied");
              }
              const audit: {
                trace: typeof record;
                stage: string;
                reason: string;
                failure?: () => "deadline" | "conflict" | undefined;
              } = { trace: record, stage: "entry", reason: "storage" };
              renewal = audit;
              const listener = closeBot;
              const deadline = b.mono() + 30000;
              const timer = setTimeout(() => {
                if (renewal === audit && life.state() !== "stop") {
                  audit.reason = "timeout";
                  try {
                    stop("renewal_failed");
                  } catch {
                    unavailable();
                  }
                }
              }, 30000);
              let rejected = false;
              let until = prior.until;
              const validate = () => {
                if (
                  !active() ||
                  backward ||
                  b.mono() >= deadline ||
                  now() >= until ||
                  renewal !== audit ||
                  closeBot !== listener
                ) {
                  audit.reason =
                    safetyFailure() ??
                    (!ready()
                      ? "stale"
                      : closeBot !== listener
                        ? "listener"
                        : b.mono() >= deadline
                          ? "timeout"
                          : now() >= until
                            ? "deadline"
                            : "limit");
                  throw Error("denied");
                }
              };
              try {
                audit.stage = "identity";
                check(h.inspectRenewal().revision === prior.revision);
                const rejection = h.rejection(args);
                if (rejection) {
                  record.renewal("identity", rejection);
                  rejected = true;
                  throw Error("denied");
                }
                audit.stage = "checking";
                const response = await h.subscribe(args, {
                  failure(reason) {
                    audit.reason = reason;
                  },
                  accepted(row) {
                    until = Math.min(until, row.until);
                    audit.failure = () =>
                      now() >= until ? "deadline" : checking(row) ? undefined : "conflict";
                    check(
                      row.revision === prior.revision + 1 &&
                        row.life === prior.life &&
                        row.id === prior.id,
                    );
                    db.sql.exec("DELETE FROM permissions WHERE used=0");
                    record.renewal("checking", "accepted");
                    audit.stage = "verify";
                    audit.reason = "challenge";
                    replyRevision = row.revision;
                  },
                  async verify(guard) {
                    const inspect = () => {
                      validate();
                      guard();
                      return replyRevision;
                    };
                    inspect();
                    if (!listener) return;
                    const join = async () => {
                      audit.stage = "join";
                      audit.reason = "stale";
                      while (supervisor?.checking()) await supervisor.checking();
                      inspect();
                    };
                    await join();
                    const fixed = directTarget(
                      () => uniqueJson(files.read("attach.json")),
                      async (args) => {
                        audit.stage = args[1] === "show" ? "show" : "chats";
                        audit.reason = "target";
                        return execute(args);
                      },
                      inspect,
                      observeRenewal,
                      b.mono,
                    );
                    await fixed.verify(fixed.guard(), join);
                    await join();
                    audit.stage = "listener";
                    audit.reason = "listener";
                    check(listener === closeBot);
                  },
                  commit() {
                    validate();
                    audit.stage = "commit";
                    audit.reason = "storage";
                  },
                  committed() {
                    audit.failure = undefined;
                    record.renewal("commit", "committed");
                  },
                });
                confirmed = h.inspectRenewal();
                if (listener) currentReceiver = receiver();
                return response;
              } catch (error) {
                if (!rejected) {
                  audit.reason = safetyFailure() ?? (now() >= until ? "deadline" : audit.reason);
                  stop("renewal_failed");
                }
                throw error;
              } finally {
                clearTimeout(timer);
                renewal = undefined;
              }
            }
            const invoke = () => invokeTool(h, "dot", method, args, daily);
            const result = method === "events/list" ? invoke() : await business(invoke);
            if (daily && method === "get_message")
              fetchedId = (args as { message_id: string }).message_id;
            record.checked(method, "ok");
            return result;
          } catch (e) {
            record.checked(method, "denied");
            throw e;
          }
        },
        (method, params) => {
          // Only an authenticated renewal may claim the first failure of the admission checks.
          if (
            method === "events/subscribe" &&
            daily &&
            (prior || confirmed) &&
            !first &&
            !renewal &&
            !startup &&
            !draining &&
            !initial &&
            life.state() === "active"
          ) {
            const entry = { trace: record, stage: "entry", reason: "storage" };
            renewal = entry;
            try {
              record.renewal("entry", "start");
              entry.stage = "identity";
              const current = h.row();
              if (
                !confirmed ||
                !current ||
                current.life !== confirmed.life ||
                current.revision !== confirmed.revision
              ) {
                entry.reason = "inactive";
                stop("renewal_failed");
                return false;
              }
              if (
                !prior ||
                (prior.state === "checking" && current.state === "active") ||
                prior.revision !== current.revision
              ) {
                return rejectBusy();
              }
              if (prior.revision === current.revision) {
                now();
                if (backward) entry.reason = "clock";
                else if (prior.until <= now()) entry.reason = "deadline";
                else if (prior.binding !== JSON.stringify(r)) entry.reason = "principal";
                else if (!ready()) entry.reason = "stale";
                else if (names.some((name) => identity(name) !== ids.get(name)))
                  entry.reason = "credential";
                else if (!unchanged()) entry.reason = "config";
                else if (state && !owner()) entry.reason = "owner";
                else if (prior.state !== "active") entry.reason = "inactive";
                else {
                  h.inspectRenewal();
                  entry.reason = "limit";
                  sync();
                  return active() && prior.revision === h.row()?.revision;
                }
                stop("renewal_failed");
                return false;
              }
            } catch {
              stop("renewal_failed");
              return false;
            } finally {
              renewal = undefined;
            }
          }
          sync();
          if (startup) {
            startupReply = ["initialize", "notifications/initialized", "ping"].includes(method);
            return startupReply && startupAllowed();
          }
          if (draining)
            return (
              life.state() === "drain" &&
              ["initialize", "notifications/initialized", "ping", "events/unsubscribe"].includes(
                method,
              )
            );
          if (only())
            return (
              initial &&
              ready() &&
              ([
                "initialize",
                "notifications/initialized",
                "ping",
                "events/unsubscribe",
                "tools/list",
              ].includes(method) ||
                (method === "tools/call" && (params as { name?: string })?.name === "get_receipt"))
            );
          if (
            prior?.state === "checking" &&
            !["events/subscribe", "events/unsubscribe", "ping"].includes(method)
          )
            return false;
          if (daily && method === "tools/call" && !businessAtEntry) return false;
          return !initial && active() && prior?.revision === h.row()?.revision;
        },
        only,
      );
      // Version rejection and GET precede MCP admission. Keep other early failures closed.
      if (startup && (response.status === 400 || response.status === 405)) startupReply = true;
      if (!startup && response.status === 200 && active()) {
        const msg = await response.clone().json();
        if (msg.result?.tools?.length === 5) tools = true;
        if (msg.result?.events?.length === 1) events = true;
      }
      return record.reply(guardReply(response, permitted));
    }
    async function admin(command: string, data?: unknown, deadline?: number) {
      if (command === "stop") {
        stop("manual");
        await shutdown;
        await completion;
        await portsClosed();
        return;
      }
      if (command === "drain") {
        if (attaching && state) {
          stop("manual");
          return shutdown;
        }
        drain();
        if (life.state() === "stop") stop();
        return;
      }
      if (command === "receipt") {
        check(files.read("trial.json") === trial.raw);
        return life.receipt(data);
      }
      if (command === "notices") return [...monitor(db), ...quota.notices()];
      if (command === "jobs") return db.jobs();
      if (command === "status")
        return () => {
          let attach_result: unknown = "unknown";
          if (state) {
            const attempt = z
              .strictObject({
                attempt: z
                  .string()
                  .regex(/^[a-f0-9]{32}$/)
                  .optional(),
              })
              .optional()
              .parse(data)?.attempt;
            try {
              attach_result = state.lookup(attempt);
            } catch {
              // A damaged ledger cannot establish a denial or authorize continued use.
              if (life.state() !== "stop") stop("attach");
            }
          }
          const business = enabled(),
            fresh = ready(),
            row = h.row(),
            u = quota.totals();
          return {
            ...u,
            reads: 0,
            ready: fresh,
            business: business && fresh,
            reason:
              life.state() !== "active"
                ? life.state()
                : !fresh
                  ? "client"
                  : !tools || !events
                    ? "discovery"
                    : !row
                      ? "subscription"
                      : !business
                        ? "attachment"
                        : "ready",
            display_pending: delivery.busy(),
            remaining: c.launchLimit - u.launches,
            tools,
            events,
            warnings: quota.notices(),
            key_until: c.keyUntil,
            approval_until: c.approvalUntil,
            phase: life.state(),
            pending,
            attached: !!closeBot,
            ...(state
              ? {
                  attaching,
                  attach_result,
                }
              : {}),
            subscription: row?.state ?? "none",
            subscription_until: row?.state === "active" ? new Date(row.until).toISOString() : null,
            challenges: db.sql
              .prepare("SELECT count(*) n FROM reservations WHERE kind='challenge'")
              .get()?.n,
          };
        };
      if (command === "usage" && life.state() !== "stop") return quota.usage(data);
      if (command !== "attach" || !state) check(active());
      if (command === "authorize") {
        check(c.profile === "trial" && !delivery.busy());
        return business(() => source.authorize(data));
      }
      if (command === "arm") {
        check(tools && events);
        return h.arm();
      }
      if (command === "reserve") {
        const p = z
          .strictObject({ kind: z.literal("manual"), id: z.string().min(1).max(100) })
          .parse(data);
        return quota.reserve("manual-" + p.id, "manual", () => ({ reserved: true }));
      }
      if (command === "attach") {
        if (state) {
          const input = z
            .strictObject({
              saved: z.literal(true),
              attempt: z
                .string()
                .regex(/^[a-f0-9]{32}$/)
                .optional(),
            })
            .parse(data);
          return attach(input.attempt ?? randomBytes(16).toString("hex"), deadline);
        }
        z.strictObject({ saved: z.literal(true) }).parse(data);
        return attach();
      }
      throw Error("denied");
    }
    check(unchanged() && quota.state() === "active");
    function accept() {
      const startup = !!supervisor?.starting();
      const prior = h.row();
      const admitted = startup ? authorized() : ready();
      const businessAtEntry =
        !!daily &&
        !!closeBot &&
        prior?.state === "active" &&
        admitted &&
        authorized() &&
        now() < prior.until;
      return (req: Request) =>
        admitted
          ? track(() => http(req, startup, prior, businessAtEntry), true)
          : Promise.resolve(new Response(null, { status: 503 }));
    }
    closeDot = await b.listen(
      c.dotPort,
      Object.assign((req: Request) => accept()(req), { accept }),
    );
    check(unchanged() && quota.state() === "active");
    if (supervisor) await supervisor.start(true);
    sync();
    check(life.state() === "active");
    return {
      record,
      admin: async (cmd: string, data?: unknown, deadline = b.mono() + 30000) => {
        const result = await track(() => admin(cmd, data, deadline));
        if (
          cmd === "attach" &&
          state &&
          !result &&
          (!enabled() || !ready() || backward || b.mono() >= deadline)
        )
          throw Error("unknown");
        return typeof result === "function" ? result() : result;
      },
      tick: () => track(tick),
      closed: () => !attaching && !!supervisor?.closed(),
      async close() {
        if (closing) return;
        closing = true;
        try {
          if (supervisor) {
            if (life.state() !== "stop" && (attaching || !state?.idle())) stop("shutdown");
            await completion;
            await (shutdown ?? supervisor.close());
            await portsClosed();
            if (life.state() === "active" && (idleClosed || supervisor.temporary())) {
              if (
                pending ||
                !state ||
                !unchanged() ||
                backward ||
                quota.state() !== "active" ||
                (h.row() && !h.active())
              )
                return "unknown" as const;
              if (state.retryable())
                return idleClosed ? ("idle_closed" as const) : ("temporary" as const);
            }
            return "stopped" as const;
          } else stop();
        } finally {
          released = true;
          if (!pending) release();
        }
      },
    };
  } catch (e) {
    detach();
    disconnect();
    try {
      await supervisor?.close();
    } finally {
      release();
    }
    throw e;
  }
}
