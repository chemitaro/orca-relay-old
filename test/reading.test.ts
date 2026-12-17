import assert from "node:assert/strict";
import test from "node:test";
import { generate } from "../src/reading.ts";
import { tree } from "./reader.ts";

test("T-09 independent Git traversal, distinct inputs, no answer in request", () => {
  const one = generate(),
    two = generate();
  assert.equal(one.request.versions.length, 2);
  for (const k of ["cap", "input"] as const) assert.notEqual(one.answer[k], two.answer[k]);
  for (const v of one.request.versions) {
    const files = one.repos[v.name];
    assert.equal(files.get(".git/HEAD")?.toString(), "ref: refs/heads/main\n");
    assert.equal(files.get(".git/refs/heads/main")?.toString().trim(), v.commit);
    const base = tree(files, one.request.base),
      work = tree(files, v.commit, one.request.base);
    for (const [path, value] of work) assert.equal(files.get(path)?.toString(), value);
    const code = work.get("charge.js")?.split("\n");
    assert.ok(code);
    assert.notEqual(code[1], base.get("charge.js")?.split("\n")[1]);
    const proof = one.answer.versions.find((x) => x.name === v.name);
    assert.ok(proof);
    assert.equal(code[1].includes("Math.min"), !proof.bug);
    assert.equal(work.get("sample.txt"), `${one.answer.input} ${proof.marker}\n`);
    assert.ok(!JSON.stringify(one.request).includes(proof.marker));
    assert.ok(!JSON.stringify(one.request).includes("11/10"));
  }
});

import { grade } from "../src/reading.ts";

test("T-09 restrict reader to the specified commits and paths and grade separately", () => {
  const { request, answer, repos } = generate();
  function readOnly(name: string, revision: string, path: string, operation = "read") {
    const v = request.versions.find((x) => x.name === name);
    assert.ok(
      v &&
        operation === "read" &&
        request.paths.includes(path) &&
        [v.commit, request.base].includes(revision),
    );
    return tree(repos[name], revision, revision === request.base ? undefined : request.base).get(
      path,
    );
  }
  const [a, b] = request.versions;
  for (const path of ["../outside", "link", "answer.json", ".git/config"])
    assert.throws(() => readOnly(a.name, a.commit, path));
  assert.throws(() => readOnly(a.name, b.commit, "rule.txt"));
  assert.throws(() => readOnly(a.name, a.commit, "rule.txt", "write"));
  const proof = {
    ...answer,
    model: "GPT-6.3 Astra",
    effort: "Persistent",
    internal: true,
    isolated: true,
    terminal: "dedicated",
    base: request.base,
    scope: request.paths,
    fix: "cap",
    confidence: "high",
    unknown: "none",
    diff: true,
  };
  assert.equal(grade(answer, request, proof), "pass");
  for (const patch of [
    { internal: false },
    { isolated: false },
    { terminal: "" },
    { model: "other" },
    { versions: [] },
    { diff: false },
  ])
    assert.equal(grade(answer, request, { ...proof, ...patch }), "unknown");
  for (const patch of [{ marker: "guess" }, { bug: true }, { line: 3 }])
    assert.equal(
      grade(answer, request, {
        ...proof,
        versions: proof.versions.map((v) => (v.bug ? v : { ...v, ...patch })),
      }),
      "fail",
    );
});

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { save } from "../src/reading.ts";

test("T-09 save only to a new private tree", (t) => {
  const root = mkdtempSync("../.workbench/tests/reading-");
  t.after(() => rmSync(root, { recursive: true }));
  const dir = `${root}/pair`;
  save(dir);
  assert.throws(() => save(dir));
  const request = JSON.parse(readFileSync(`${dir}/request.json`, "utf8"));
  for (const v of request.versions)
    assert.equal(readFileSync(`${dir}/${v.name}/.git/refs/heads/main`, "utf8").trim(), v.commit);
});
