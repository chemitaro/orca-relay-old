import { timingSafeEqual } from "node:crypto";
import { jwtVerify } from "jose";
export type Side = "orca" | "dot";
export type Auth = {
  publicKey: CryptoKey;
  subject: string;
  issuer: string;
  resource: string;
  client: string;
  bearer: string;
  host: string;
  origin: string;
};
export function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export async function handle(
  side: Side,
  a:
    | Auth
    | {
        trial: ReturnType<
          typeof import("./trial.ts").prepare | typeof import("./trial.ts").prepareDirect
        >;
        host: string;
        origin: string;
      },
  r: Request,
  now: () => number,
  invoke: (method: string, args: unknown) => unknown,
  admit: (method: string, params: unknown) => boolean = () => true,
  receiptOnly = () => false,
  journalShape?: (stage: "invalid" | "denied", reason: string) => void,
) {
  const fail = (status: number) => new Response(null, { status });
  const dedicated = "trial" in a;
  const profile =
    dedicated && side === "dot" && "profile" in a.trial.config ? a.trial.config.profile : undefined;
  const daily = profile === "daily";
  const schemas = daily ? dailySchemas : tools;
  const url = new URL(r.url),
    resource = dedicated ? new URL("/mcp", url) : new URL(a.resource),
    metadata = "/.well-known/oauth-protected-resource" + resource.pathname;
  if (
    r.headers.get("host") !== a.host ||
    (r.headers.has("origin") && r.headers.get("origin") !== a.origin)
  )
    return fail(403);
  if (!dedicated && side === "dot" && url.pathname === metadata && r.method === "GET")
    return Response.json({
      resource: a.resource,
      authorization_servers: [a.issuer],
      scopes_supported: ["relay"],
    });
  if (url.pathname !== resource.pathname) return fail(404);
  if (r.method !== "POST") return fail(405);
  const key = r.headers.get("authorization")?.match(/^Bearer ([^ ]+)$/i)?.[1];
  try {
    if (dedicated) {
      const forwarded = r.headers.get("x-relay-forwarder");
      if (
        side === "dot"
          ? r.headers.has("authorization") || !forwarded || !equal(forwarded, a.trial.forwarder)
          : forwarded !== null || !key || !equal(key, a.trial.bot)
      )
        throw Error();
    } else {
      if (!key) throw Error();
      if (side === "orca") {
        if (!equal(key, a.bearer)) throw Error();
      } else {
        const { payload: p } = await jwtVerify(key, a.publicKey, {
          algorithms: ["ES256"],
          issuer: a.issuer,
          audience: a.resource,
          subject: a.subject,
          currentDate: new Date(now()),
          requiredClaims: ["exp"],
        });
        if (
          p.client_id !== a.client ||
          typeof p.scope !== "string" ||
          !p.scope.split(" ").includes("relay")
        )
          throw Error();
      }
    }
  } catch {
    if (dedicated) return fail(401);
    return new Response(null, {
      status: 401,
      headers: {
        "WWW-Authenticate":
          side === "dot" ? `Bearer resource_metadata="${resource.origin}${metadata}"` : "Bearer",
      },
    });
  }
  if (r.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415);
  let data: unknown;
  try {
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > 131072) return fail(413);
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return fail(400);
  }
  const msg = envelope.safeParse(data).data;
  if (!msg) return fail(400);
  const { method, id } = msg;
  let params = msg.params === undefined ? {} : msg.params;
  if (dedicated) {
    const obj = z.record(z.string(), z.unknown()).safeParse(params).data;
    if (!obj) return fail(400);
    if ("_meta" in obj && !z.record(z.string(), z.unknown()).safeParse(obj._meta).success)
      return fail(400);
    delete obj._meta;
    if (
      (method === "tools/list" || method === "events/list") &&
      (obj.cursor === null || obj.cursor === "")
    )
      delete obj.cursor;
    params = obj;
    if (
      method !== "initialize" &&
      !versions.includes(r.headers.get("mcp-protocol-version") ?? "2025-03-26")
    )
      return fail(400);
  }
  if (!admit(method, params)) return fail(403);
  const ok = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
  const error = (code = -32602, message = "invalid") =>
    Response.json({ jsonrpc: "2.0", id, error: { code, message } });
  if (method !== "initialize" && !dedicated && r.headers.get("mcp-protocol-version") !== version)
    return fail(400);
  if (method === "notifications/initialized" && id === undefined && empty.safeParse(params).success)
    return fail(202);
  if (id === undefined) return fail(400);
  if (method === "initialize")
    return (dedicated ? trialInit : init).safeParse(params).success
      ? ok({
          protocolVersion:
            dedicated && versions.includes((params as { protocolVersion: string }).protocolVersion)
              ? (params as { protocolVersion: string }).protocolVersion
              : version,
          serverInfo: { name: "relay", version: "1" },
          capabilities: { tools: {}, ...(side === "dot" ? { events: {} } : {}) },
        })
      : error();
  if (method === "ping" || method === "tools/list") {
    if (!empty.safeParse(params).success) return error();
    if (method === "ping") return ok({});
    const only = receiptOnly();
    const advertised = profile ? dotTools(daily, only) : definitions;
    return ok({
      tools: only ? advertised.filter((tool) => tool.name === "get_receipt") : advertised,
    });
  }
  if (
    side === "dot" &&
    ["events/list", "events/subscribe", "events/unsubscribe"].includes(method)
  ) {
    try {
      return ok(await invoke(method, params));
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      if (dedicated && !["challenge_failed", "timeout", "unsafe_destination"].includes(reason))
        return error();
      if (method === "events/subscribe")
        return Response.json({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32015,
            message: "verification failed",
            data: { reason: dedicated ? reason : "verification_failed" },
          },
        });
      return error();
    }
  }
  if (method !== "tools/call") return error(-32601);
  const input = call.safeParse(params).data;
  const request = params as { name?: unknown; arguments?: unknown };
  const receipt = profile && request?.name === "get_receipt";
  function rejection(stage: "invalid" | "denied") {
    const arg = request.arguments;
    const object = arg !== null && typeof arg === "object" && !Array.isArray(arg);
    const keys = ["message_id", "client_msg_id", "request_ref"];
    const present = keys.filter((key) => object && Object.hasOwn(arg, key));
    const names = present.join(",") || "none";
    function category() {
      if (!Object.keys(request).every((k) => k === "name" || k === "arguments")) return "outer";
      if (!object) return "arguments";
      if (Object.keys(arg).some((key) => !keys.includes(key))) return "unknown";
      if (!present.length) return "empty";
      if (present.length > 1) return "multiple";
      if (!daily && names === "request_ref") return "profile";
      return stage === "invalid" ? "format" : "unconfirmed";
    }
    const reason = category();
    journalShape?.(stage, names + ":" + reason);
    return receiptGuide(daily) + "受信キー=" + names + "、分類=" + reason + "。";
  }
  const invalid = () => (receipt ? error(-32602, rejection("invalid")) : error());
  if (!input || !Object.hasOwn(tools, input.name)) return invalid();
  const args = schemas[input.name as keyof typeof tools].safeParse(input.arguments);
  if (!args.success) return invalid();
  const result = (value: unknown, isError = false) =>
    ok({ isError, content: [{ type: "text", text: JSON.stringify(value) }] });
  try {
    const value = await invoke(input.name, args.data);
    if (daily && input.name === "get_message") {
      const { metadata, lines } = value as ReturnType<
        ReturnType<typeof import("./references.ts").dailyTools>["get"]
      >;
      const content = lines.map((text) => ({ type: "text", text }));
      if ((r.headers.get("mcp-protocol-version") ?? "2025-03-26") === "2025-03-26") {
        content.unshift({ type: "text", text: JSON.stringify(metadata) });
        return ok({ isError: false, content });
      }
      return ok({ isError: false, structuredContent: metadata, content });
    }
    return result(value);
  } catch (e) {
    if (e instanceof Error && e.message === "id_conflict")
      return result({ code: "id_conflict" }, true);
    if (profile && input.name === "get_receipt")
      return result(
        {
          code: "denied",
          hint: rejection("denied"),
        },
        true,
      );
    return result({ code: "denied" }, true);
  }
}

import { z } from "zod";
import { dailySchemas, definitions, dotTools, receiptGuide, tools } from "./schema.ts";
import { ref } from "./start.ts";

const version = "2025-11-25";
const empty = z.strictObject({});
const envelope = z.strictObject({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.int(), ref]).optional(),
  method: ref,
  params: z.unknown().optional(),
});
const init = z.strictObject({
  protocolVersion: z.literal(version),
  clientInfo: z.strictObject({ name: ref, version: ref }),
  capabilities: z.record(z.string(), z.unknown()),
});
const call = z.strictObject({ name: ref, arguments: z.unknown() });

export const versions = [version, "2025-06-18", "2025-03-26"];
const trialInit = init.extend({
  protocolVersion: ref,
  clientInfo: init.shape.clientInfo.extend({
    title: ref.optional(),
    description: z.string().optional(),
    websiteUrl: z.string().optional(),
    icons: z.array(z.record(z.string(), z.unknown())).optional(),
  }),
});
