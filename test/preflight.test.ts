import assert from "node:assert/strict";
import test from "node:test";
import { inspectionSchema, preflight } from "../src/trial.ts";
import { directFiles, files, now } from "./trial.ts";

test("T-01 valid offline trial needs only reads", () => {
  assert.equal(
    preflight(["--preflight", "trial.json"], () => directFiles(), now),
    0,
  );
});

import { readFileSync } from "node:fs";
import { sample } from "./trial.ts";

test("T-01 legacy profiles are inspection-only for every version", () => {
  for (const version of ["1.4.312", "1.4.313"])
    assert.deepEqual(inspectionSchema.parse({ ...sample, version }), { ...sample, version });
  assert.throws(() => inspectionSchema.parse({ ...sample, version: "unknown" }));
  const run = (version: string) =>
    preflight(["--preflight", "trial.json"], () => files({ ...sample, version }), now);
  assert.deepEqual([run("1.4.313"), run("1.4.312")], [1, 1]);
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
  ]) {
    assert.equal(run(files(input)), 1);
    if (input.mode === "b") {
      const { version, ...patch } = input;
      assert.equal(run(directFiles(patch)), 1);
    }
  }
  for (const [k, v] of [
    ["ledger.sqlite3", ""],
    ["ledger.sqlite3-wal", ""],
    ["bot", "bad"],
    ["seal", Buffer.alloc(32, 1).toString("base64")],
  ]) {
    const f = directFiles();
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

test("T-14 initial file reads are prohibited in the direct trial", () => {
  for (const reads of [0, 5, Number.MAX_SAFE_INTEGER, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(
      preflight(["--preflight", "trial.json"], () => directFiles({ reads }), now),
      reads === 0 ? 0 : 1,
    );
  }
});

import { checkCapabilities } from "../src/capabilities.ts";
import { directCli, directMapping } from "./raw.ts";

const usage: Record<string, string> = {
  show: "<id> [--json]",
  run: "<id> [--json]",
  runs: "[--id <automation-id>] [--limit <n>] [--cursor <cursor>] [--json]",
  read: "<id> [--limit <n>] [--json]",
  chats: "[--bot <name>] [--all] [--json]",
};
export function compatible(args: string[]) {
  const [group, op] = args;
  if (args.at(-1) === "--help")
    return `orca ${group} ${op}\n\nUsage: orca ${group} ${op} ${usage[op]}\n`;
  const reply = directCli(args);
  if (op === "runs") Object.assign(reply, { result: { runs: [], nextCursor: null } });
  if (op === "read")
    Object.assign(reply, {
      result: {
        orcaSessionId: directMapping.chat,
        kind: "chat",
        agent: directMapping.agent,
        source: "chat",
        entries: [],
        limited: false,
      },
    });
  return JSON.stringify(reply);
}
test("T-04 check capabilities using only help and four reads, without a version probe", async () => {
  const calls: string[][] = [];
  const result = await checkCapabilities(directMapping, async (args) => {
    calls.push(args);
    return compatible(args);
  });
  assert.deepEqual(result, { history: "empty" });
  assert.equal(calls.length, 9);
  assert.deepEqual(
    calls.filter((a) => a[1] === "run"),
    [["automations", "run", "--help"]],
  );
  assert.deepEqual(
    calls
      .filter((a) => a.at(-1) === "--json")
      .map((a) => a[1])
      .sort(),
    ["chats", "read", "runs", "show"],
  );
  for (let i = 0; i < calls.length; i++) {
    for (const failure of ["empty", "missing", "oversize", "throw", "duplicate", "runtime"]) {
      if (calls[i].at(-1) === "--help" && ["duplicate", "runtime"].includes(failure)) continue;
      let n = 0;
      await assert.rejects(
        checkCapabilities(directMapping, async (args) => {
          const raw = compatible(args);
          if (n++ !== i) return raw;
          if (failure === "empty") return "";
          if (failure === "throw") throw Error("timeout");
          if (failure === "oversize") return raw + " ".repeat(65537);
          if (failure === "duplicate") return raw.replace("{", '{ "o\\u006b": false,');
          if (failure === "runtime") return raw.replace('"runtime"', '"other"');
          return raw.includes("Usage:") ? raw.replace("--json", "--other") : "{}";
        }),
        (error) => {
          const [group, op] = calls[i];
          const help = calls[i].at(-1) === "--help";
          assert.deepEqual((error as { report: unknown }).report, {
            check: `${group} ${op}${help ? " --help" : ""}`,
            reason:
              failure === "throw"
                ? "execution"
                : failure === "runtime"
                  ? "runtime"
                  : failure === "empty"
                    ? "missing"
                    : "shape",
          });
          return true;
        },
      );
      assert.equal(n, i + 1);
    }
  }
});
