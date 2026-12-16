import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

test("T-12 PR checks only", () => {
  const file = "../.github/workflows/checks.yml";
  assert.ok(existsSync(file), "PR checks missing");
  const yaml = readFileSync(file, "utf8");
  assert.match(yaml, /on: pull_request\npermissions:\n {2}contents: read/);
  assert.match(yaml, /persist-credentials: false/);
  assert.match(yaml, /node-version-file: .node-version/);
  assert.doesNotMatch(yaml, /write|secrets|deploy|src\/main|pull_request_target/);
  assert.equal(yaml.match(/uses: actions\/(checkout|setup-node)@[a-f0-9]{40}/g)?.length, 2);
  assert.deepEqual(
    Array.from(yaml.matchAll(/- run: (.*)/g), (m) => m[1]),
    ["npm ci --ignore-scripts", "npm run lint", "npm run typecheck", "npm test"],
  );
  assert.equal(process.versions.node, readFileSync("../.node-version", "utf8").trim());
  assert.equal(readdirSync(".").filter((x) => x.endsWith(".test.ts")).length >= 12, true);
});
test("T-12 no credentials, child processes or network", () => {
  assert.deepEqual(Object.keys(process.env), []);
  for (const key of ["child", "net", "worker"] as const)
    assert.equal(process.permission.has(key), false);
  for (const path of ["../.env", "../.git/config", "../.workbench/private"])
    assert.equal(process.permission.has("fs.read", path), false);
});
