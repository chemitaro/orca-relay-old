import type { Ledger } from "../src/ledger.ts";
import { type Network, Subscriptions } from "../src/webhook.ts";
export const url = "https://callback.invalid/inbox";
export const secret = (n = 24) => `whsec_${Buffer.alloc(n, 7).toString("base64")}`;
export const unsub = {
  name: "orca.message.created",
  arguments: { context_ref: "trial" },
  delivery: { mode: "webhook", url },
};
export const sub = (n = 24) => ({ ...unsub, delivery: { ...unsub.delivery, secret: secret(n) } });
export const address = [93, 180, 12, 4].join(".");
export function transport() {
  const calls: { body: Buffer; headers: Record<string, string> }[] = [];
  const net: Network = {
    resolve: async () => [address],
    send: async (_url, ip, packet, before) => {
      before(ip, () => calls.push(packet));
      return { status: 200, body: packet.body };
    },
  };
  return { net, calls };
}
export function hooks(db: Ledger) {
  const { net, calls } = transport();
  const create = (other = db) => new Subscriptions(other, Buffer.alloc(32, 2), url, net);
  return { calls, net, create, h: create() };
}
