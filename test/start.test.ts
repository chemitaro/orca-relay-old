import assert from "node:assert/strict";
import test from "node:test";
import { boot } from "../src/start.ts";

test("T-01 default never opens configuration", () => {
  let opened = 0;
  boot([], () => opened++);
  assert.equal(opened, 0);
});

import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { permit, privateRead } from "../src/start.ts";

test("T-01 owner only, no links", (t) => {
  mkdirSync(".workbench", { recursive: true });
  const dir = mkdtempSync(".workbench/config-");
  t.after(() => rmSync(dir, { recursive: true }));
  const file = `${dir}/config`;
  writeFileSync(file, "{}", { mode: 0o600 });
  assert.equal(privateRead(file), "{}");
  chmodSync(file, 0o644);
  assert.throws(() => privateRead(file));
  chmodSync(file, 0o600);
  chmodSync(dir, 0o770);
  assert.throws(() => privateRead(file));
});
test("T-01 only approved effects within budget", () => {
  const config = {
    approved: true,
    registration: "trial",
    version: "one",
    destination: "fixed",
    secretRef: "credential",
    until: 10,
    max: 2,
  };
  let current: unknown = config;
  const gate = permit(
    () => current,
    () => 5,
  );
  assert.ok(gate);
  let calls = 0;
  for (const change of [
    { approved: false },
    { until: 5 },
    { secretRef: "" },
    { destination: "other" },
    { version: "two" },
    { registration: null },
    {},
  ]) {
    current = { ...config, ...change };
    gate.run(0, () => calls++);
  }
  gate.run(2, () => calls++);
  gate.stop();
  gate.run(0, () => calls++);
  assert.equal(calls, 1);
  assert.equal(
    permit(
      () => undefined,
      () => 0,
    ),
    null,
  );
});
