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
  a: Auth,
  r: Request,
  now: () => number,
  invoke: (method: string, args: unknown) => unknown,
) {
  const fail = (status: number) => new Response(null, { status });
  const url = new URL(r.url),
    resource = new URL(a.resource),
    metadata = "/.well-known/oauth-protected-resource" + resource.pathname;
  if (
    r.headers.get("host") !== a.host ||
    (r.headers.has("origin") && r.headers.get("origin") !== a.origin)
  )
    return fail(403);
  if (side === "dot" && url.pathname === metadata && r.method === "GET")
    return Response.json({
      resource: a.resource,
      authorization_servers: [a.issuer],
      scopes_supported: ["relay"],
    });
  if (url.pathname !== resource.pathname) return fail(404);
  if (r.method !== "POST") return fail(405);
  const key = r.headers.get("authorization")?.match(/^Bearer ([^ ]+)$/i)?.[1];
  try {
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
  } catch {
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
  const { method, id, params = {} } = msg;
  const ok = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
  const error = (code = -32602) =>
    Response.json({ jsonrpc: "2.0", id, error: { code, message: "invalid" } });
  if (method !== "initialize" && r.headers.get("mcp-protocol-version") !== version)
    return fail(400);
  if (method === "notifications/initialized" && id === undefined && empty.safeParse(params).success)
    return fail(202);
  if (id === undefined) return fail(400);
  if (method === "initialize")
    return init.safeParse(params).success
      ? ok({
          protocolVersion: version,
          serverInfo: { name: "relay", version: "1" },
          capabilities: { tools: {}, ...(side === "dot" ? { events: {} } : {}) },
        })
      : error();
  if (method === "ping" || method === "tools/list")
    return empty.safeParse(params).success
      ? ok(method === "ping" ? {} : { tools: definitions })
      : error();
  if (
    side === "dot" &&
    ["events/list", "events/subscribe", "events/unsubscribe"].includes(method)
  ) {
    try {
      return ok(await invoke(method, params));
    } catch {
      if (method === "events/subscribe")
        return Response.json({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32015,
            message: "verification failed",
            data: { reason: "verification_failed" },
          },
        });
      return error();
    }
  }
  if (method !== "tools/call") return error(-32601);
  const input = call.safeParse(params).data;
  if (!input || !Object.hasOwn(tools, input.name)) return error();
  const args = tools[input.name as keyof typeof tools].safeParse(input.arguments);
  if (!args.success) return error();
  const result = (value: unknown, isError = false) =>
    ok({ isError, content: [{ type: "text", text: JSON.stringify(value) }] });
  try {
    return result(await invoke(input.name, args.data));
  } catch (e) {
    return result(
      { code: e instanceof Error && e.message === "id_conflict" ? "id_conflict" : "denied" },
      true,
    );
  }
}

import { z } from "zod";
import { definitions, tools } from "./schema.ts";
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
