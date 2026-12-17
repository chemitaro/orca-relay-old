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
      },
    },
    input,
    () => {},
  );
  assert.deepEqual(seen, ["stop", "jobs", "notices", "withdraw"]);
});
