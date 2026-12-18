import assert from "node:assert/strict";
import test from "node:test";
import { preflight } from "../src/trial.ts";
import { files, now } from "./trial.ts";

test("T-01 valid offline trial needs only reads", () => {
  assert.equal(
    preflight(["--preflight", "trial.json"], () => files(), now),
    0,
  );
});

import { readFileSync } from "node:fs";
import { sample } from "./trial.ts";

test("T-01 preflight accepts Orca 1.4.313 and rejects 1.4.312", () => {
  const run = (version: string) =>
    preflight(["--preflight", "trial.json"], () => files({ ...sample, version }), now);
  assert.deepEqual([run("1.4.313"), run("1.4.312")], [0, 1]);
});

test("T-01 fail closed on missing permission, deadline, reuse or credential mix", () => {
  const args = ["--preflight", "trial.json"];
  const run = (f: ReturnType<typeof files>) => preflight(args, () => f, now);
  for (const a of [[], ["--enable", "trial.json"], [...args, "extra"]])
    assert.equal(
      preflight(
        a,
        () => {
          throw Error("unexpected");
        },
        now,
      ),
      1,
    );
  for (const input of [
    JSON.parse(readFileSync("../src/trial.example.json", "utf8")),
    {},
    ...sample.approvals.map((_, i) => ({ ...sample, approvals: sample.approvals.with(i, false) })),
    ...[
      { enabled: false },
      { legacy: true },
      { read: false },
      { exclusive: false },
      { start: now + 1 },
      { approved: now + 1 },
      { due: now },
      { end: now + 600000 },
      { dotPort: sample.botPort },
      { end: sample.end + 1 },
      { forecast: 3001 },
      { owner: "" },
      { host: "external" },
    ].map((row) => ({ ...sample, ...row })),
  ])
    assert.equal(run(files(input)), 1);
  for (const [k, v] of [
    ["ledger.sqlite3", ""],
    ["ledger.sqlite3-wal", ""],
    ["bot", "bad"],
    ["seal", Buffer.alloc(32, 1).toString("base64")],
  ]) {
    const f = files();
    f.values.set(k, v);
    assert.equal(run(f), 1);
  }
});

import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { privateRead } from "../src/start.ts";

test("T-01 exact private modes", (t) => {
  const root = mkdtempSync("../.workbench/tests/preflight-");
  t.after(() => rmSync(root, { recursive: true }));
  const path = `${root}/trial.json`;
  writeFileSync(path, "{}", { mode: 0o600 });
  assert.equal(privateRead(path, true), "{}");
  chmodSync(path, 0o400);
  assert.throws(() => privateRead(path, true));
  chmodSync(path, 0o600);
  chmodSync(root, 0o750);
  assert.throws(() => privateRead(path, true));
});

test("T-14 initial reads accept exactly nonnegative safe integers", () => {
  for (const reads of [5, Number.MAX_SAFE_INTEGER, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(
      preflight(["--preflight", "trial.json"], () => files({ ...sample, reads }), now),
      reads === 5 || reads === Number.MAX_SAFE_INTEGER ? 0 : 1,
    );
  }
});
