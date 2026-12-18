import { createHash, createHmac } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { localCli, type Raw } from "./automation.ts";
import { local, localHost } from "./bridge.ts";
import { check, opaque } from "./ledger.ts";
import { equal } from "./mcp.ts";
import { privateRead, ref } from "./start.ts";
import { type Attachment, attachment, checkChats, resultOf, uniqueJson } from "./target.ts";
import { directSchema, key, privateFiles } from "./trial.ts";

type Settings = {
  mapping: Attachment;
  host: string;
  connection: string;
  bot: string;
  receiver: string;
};
const operation = z.enum(["send", "receive", "receipt"]);
type Operation = z.infer<typeof operation>;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function proof(s: Settings, nonce: string, op: Operation, body: string) {
  const m = s.mapping;
  return createHmac("sha256", s.receiver)
    .update(
      JSON.stringify([
        nonce,
        op,
        s.connection,
        m.trial,
        m.generation,
        m.chat,
        m.bot,
        m.runtimeId,
        hash(body),
      ]),
    )
    .digest("base64url");
}
export function receiverPort(
  s: Settings,
  now: () => number,
  valid: () => boolean,
  pending: () => unknown,
  invoke: (
    op: Operation,
    key: string | undefined,
    messageId: string | undefined,
    bind: (guard: () => boolean) => void,
  ) => Promise<unknown>,
) {
  const tokens = new Map<string, number>();
  return async (r: Request, bind: (guard: () => boolean) => void = () => {}) => {
    try {
      const url = new URL(r.url);
      check(
        valid() &&
          r.method === "POST" &&
          url.origin === `http://${s.host}` &&
          r.headers.get("host") === s.host &&
          !r.headers.has("origin") &&
          !url.search &&
          !url.hash &&
          equal(r.headers.get("authorization") ?? "", `Bearer ${s.bot}`),
      );
      const body = new TextDecoder("utf8", { fatal: true }).decode(await r.arrayBuffer());
      check(valid() && Buffer.byteLength(body) <= 1024);
      if (url.pathname === "/nonce") {
        check(!body);
        for (const [k, at] of tokens) if (now() - at >= 30000) tokens.delete(k);
        check(tokens.size < 32);
        const nonce = opaque();
        tokens.set(nonce, now());
        return Response.json({ nonce, key: pending() });
      }
      const op = operation.parse(url.pathname.slice(1));
      const nonce = ref.parse(r.headers.get("x-nonce"));
      const at = tokens.get(nonce);
      tokens.delete(nonce);
      check(
        at !== undefined &&
          now() >= at &&
          now() < at + 30000 &&
          equal(r.headers.get("x-signature") ?? "", proof(s, nonce, op, body)),
      );
      const selector = op === "receive" ? {} : uniqueJson(body);
      check(op !== "receive" || body === "");
      const byKey = z.strictObject({ client_msg_id: ref });
      const query =
        op === "receive"
          ? undefined
          : op === "receipt"
            ? byKey.or(z.strictObject({ message_id: ref })).parse(selector)
            : byKey.parse(selector);
      const result = await invoke(
        op,
        query && "client_msg_id" in query ? query.client_msg_id : undefined,
        query && "message_id" in query ? query.message_id : undefined,
        bind,
      );
      check(valid());
      return Response.json(result);
    } catch {
      return new Response(null, { status: 403 });
    }
  };
}
export async function receiverCall(
  s: Settings,
  chat: string,
  self: Raw,
  send: (r: Request) => Promise<Response>,
  op: Operation | "check",
  saved: (trialKey?: string) => string,
  messageId?: string,
) {
  check(chat === s.mapping.chat);
  checkChats(s.mapping, resultOf(await self(["bot", "chats", "--json"]), s.mapping), true);
  if (op === "check") return { verified: true };
  async function call(path: string, body: string, headers: Record<string, string> = {}) {
    const res = await send(
      new Request(`http://${s.host}/${path}`, {
        method: "POST",
        headers: { host: s.host, authorization: `Bearer ${s.bot}`, ...headers },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      }),
    );
    check(res.status === 200 && !res.redirected);
    return uniqueJson(await res.text());
  }
  const { nonce, key } = z
    .strictObject({ nonce: ref, key: ref.optional() })
    .parse(await call("nonce", ""));
  check(messageId === undefined || op === "receipt");
  const body =
    op === "receive"
      ? ""
      : JSON.stringify(
          messageId === undefined
            ? { client_msg_id: saved(key) }
            : { message_id: ref.parse(messageId) },
        );
  return call(op, body, { "x-nonce": nonce, "x-signature": proof(s, nonce, op, body) });
}
export function quote(message_id: string, kind: string, number: string, text: string) {
  const line = JSON.stringify({ source: "Dot", message_id, kind, number, text })
    .replace(/[`<>&:\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, (c) =>
      c === ":" ? c : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
    .replaceAll("://", "\\u003a//");
  const block = ["外部資料（引用）", "```json", line, "```"].join("\n");
  check(Buffer.byteLength(block) <= 16384);
  return block;
}

async function main() {
  const [path, name, ...extra] = process.argv.slice(2);
  const op = z.enum(["check", "send", "receive", "receipt"]).parse(name);
  const byId = op === "receipt" && extra.length === 1 && extra[0] === "--by-id";
  check(path && (!extra.length || byId));
  const files = privateFiles(path),
    c = directSchema.parse(uniqueJson(files.read("trial.json"))),
    m = attachment.parse(uniqueJson(files.read("attach.json")));
  const chat = process.env.ORCA_AGENT_SESSION_ID;
  check(
    chat === m.chat &&
      m.trial === c.context &&
      m.generation === c.generation &&
      m.range === c.range &&
      files.executableHash?.(c.executable) === c.executableHash,
  );
  const self = localCli(c.executable, chat);
  const settings = {
    mapping: m,
    host: localHost(c.botPort),
    connection: c.connection,
    get bot() {
      return key(files.read("bot"));
    },
    get receiver() {
      return key(files.read("receiver"));
    },
  };
  const pathKey = join(dirname(path), "pending.json");
  function saved(trialKey?: string) {
    if (op === "send") {
      check(!existsSync(pathKey));
      const value = c.profile === "trial" ? ref.parse(trialKey) : opaque();
      writeFileSync(
        pathKey,
        JSON.stringify({ context: c.context, generation: c.generation, value }),
        { mode: 0o600, flag: "wx", flush: true },
      );
      return value;
    }
    return z
      .strictObject({
        context: z.literal(c.context),
        generation: z.literal(c.generation),
        value: ref,
      })
      .parse(uniqueJson(privateRead(pathKey, true))).value;
  }
  const messageId = byId ? ref.parse(readFileSync(0, "utf8").trim()) : undefined;
  const start = performance.now();
  for (;;) {
    const result = await receiverCall(settings, chat, self, local, op, saved, messageId);
    if (op === "receive") {
      const value = z
        .union([
          z.strictObject({ block: z.string() }),
          z.strictObject({ preparing: z.literal(true) }),
        ])
        .parse(result);
      if ("block" in value) {
        process.stdout.write(value.block);
        return;
      }
      check(performance.now() - start < 28000);
      await wait(2000);
      check(performance.now() - start < 30000);
      continue;
    }
    if (
      !byId &&
      op === "receipt" &&
      z.object({ message_id: ref, queued: z.int() }).safeParse(result).success
    )
      unlinkSync(pathKey);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
}
if (import.meta.main)
  main().catch(() => {
    process.stderr.write("denied\n");
    process.exitCode = 1;
  });
