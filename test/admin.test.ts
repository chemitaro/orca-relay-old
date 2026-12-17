import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import { manage } from "../src/main.ts";

test("existing admin still accepts reconciliation and withdrawal after stop", async () => {
  const seen: string[] = [];
  const input = Readable.from(
    ["stop", "jobs", "notices", "withdraw"].map(
      (command) => `${JSON.stringify({ command, data: true })}\n`,
    ),
  );
  await manage(
    {
      tick: async () => {},
      stop: () => {},
      admin(command) {
        seen.push(command);
      },
      withdraw(ok) {
        assert.ok(ok);
        seen.push("withdraw");
        return { result: "manual", remaining: [] };
      },
    },
    input,
    () => {},
  );
  assert.deepEqual(seen, ["stop", "jobs", "notices", "withdraw"]);
});

import { PassThrough } from "node:stream";

test("T-19 EOF stops live management while attach is pending", async () => {
  const input = new PassThrough();
  const pending = Promise.withResolvers<void>(),
    started = Promise.withResolvers<void>();
  let closed = 0;
  const managed = manage(
    {
      tick: async () => {},
      stop: () => {
        closed++;
      },
      stopOnEnd: true,
      async admin() {
        started.resolve();
        await pending.promise;
      },
    },
    input,
    () => {},
  );
  input.write('{"command":"attach"}\n');
  await started.promise;
  input.end();
  await new Promise((resolve) => setImmediate(resolve));
  const before = closed;
  pending.resolve();
  await managed;
  assert.equal(before, 1);
  assert.equal(closed, 1);
});
