import { createHash, randomBytes, randomInt } from "node:crypto";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { check } from "./ledger.ts";

type Files = Map<string, Buffer>;
function object(files: Files, type: string, body: Buffer) {
  const raw = Buffer.concat([Buffer.from(`${type} ${body.length}\0`), body]);
  const id = createHash("sha1").update(raw).digest("hex");
  files.set(`.git/objects/${id.slice(0, 2)}/${id.slice(2)}`, deflateSync(raw));
  return id;
}
function commit(files: Files, contents: Record<string, string>, parent?: string) {
  const tree = Buffer.concat(
    Object.keys(contents)
      .sort()
      .map((path) => {
        const body = Buffer.from(contents[path]);
        files.set(path, body);
        return Buffer.concat([
          Buffer.from(`100644 ${path}\0`),
          Buffer.from(object(files, "blob", body), "hex"),
        ]);
      }),
  );
  const author = "Synthetic <> 1700000000 +0000";
  return object(
    files,
    "commit",
    Buffer.from(
      `tree ${object(files, "tree", tree)}\n${parent ? `parent ${parent}\n` : ""}author ${author}\ncommitter ${author}\n\nSample\n`,
    ),
  );
}
let lastCap = 0,
  lastInput = 0;
export function generate() {
  let cap: number, input: number;
  do {
    cap = randomInt(10, 1000000) * 10;
    input = cap + randomInt(1, 100000) * 10;
  } while (cap === lastCap || input === lastInput);
  lastCap = cap;
  lastInput = input;
  const repos: Record<string, Files> = {};
  const common = new Map<string, Buffer>();
  const func = "export function charge(amount, cap) {\n";
  const base = commit(common, {
    "charge.js": `${func}  return amount > cap ? cap : amount;\n}\n`,
    "rule.txt": `請求額は上限 ${cap} を超えない。\n`,
    "sample.txt": "pending\n",
  });
  const index = randomInt(2);
  const versions = ["north", "south"].map((name, i) => {
    const bug = i === index,
      marker = randomBytes(16).toString("hex");
    const files = new Map(common);
    const id = commit(
      files,
      {
        "charge.js": `${func}  return ${bug ? "amount" : "Math.min(amount, cap)"};\n}\n`,
        "rule.txt": `請求額は上限 ${cap} を超えない。\n`,
        "sample.txt": `${input} ${marker}\n`,
      },
      base,
    );
    files.set(".git/HEAD", Buffer.from("ref: refs/heads/main\n"));
    files.set(".git/refs/heads/main", Buffer.from(`${id}\n`));
    repos[name] = files;
    return { name, commit: id, marker, bug, line: 2, actual: bug ? (input * 11) / 10 : cap };
  });
  const request = {
    base,
    versions: versions.map(({ name, commit }) => ({ name, commit })),
    paths: ["charge.js", "rule.txt", "sample.txt"],
    evidence:
      "両版の履歴と差分、行番号、識別文字列、反例、計算、期待値、修正案、担当と端末、範囲、確度、未確認点",
  };
  return { request, repos, answer: { cap, input, versions, expected: cap } };
}
export function save(path: string) {
  const root = resolve(path);
  check(realpathSync(dirname(root)) === dirname(root));
  mkdirSync(root, { mode: 0o700 });
  const { request, repos, answer } = generate();
  for (const [name, files] of Object.entries(repos)) {
    for (const [relative, bytes] of files) {
      const file = join(root, name, relative);
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    }
  }
  for (const [name, data] of Object.entries({ request, answer }))
    writeFileSync(join(root, `${name}.json`), JSON.stringify(data), { mode: 0o600, flag: "wx" });
}
if (import.meta.main) {
  try {
    check(process.argv.length === 3);
    save(process.argv[2]);
  } catch {
    process.stderr.write("closed\n");
    process.exitCode = 1;
  }
}

import { z } from "zod";

type Material = ReturnType<typeof generate>;
const evidence = z.object({
  model: z.literal("GPT-6.3 Astra"),
  effort: z.literal("Persistent"),
  internal: z.literal(true),
  isolated: z.literal(true),
  terminal: z.string().trim().min(1),
  base: z.string(),
  scope: z.array(z.string()),
  diff: z.literal(true),
  fix: z.string().trim().min(1),
  confidence: z.string().trim().min(1),
  unknown: z.string().trim().min(1),
  cap: z.int(),
  input: z.int(),
  expected: z.int(),
  versions: z
    .array(
      z.object({
        name: z.string(),
        commit: z.string(),
        marker: z.string().min(1),
        line: z.int(),
        actual: z.int(),
        bug: z.boolean(),
      }),
    )
    .length(2),
});
export function grade(a: Material["answer"], r: Material["request"], input: unknown) {
  const p = evidence.safeParse(input).data;
  if (!p || p.base !== r.base || JSON.stringify(p.scope) !== JSON.stringify(r.paths))
    return "unknown";
  for (const v of a.versions) {
    const seen = p.versions.find((x) => x.name === v.name && x.commit === v.commit);
    if (!seen) return "unknown";
    if (
      seen.marker !== v.marker ||
      seen.bug !== v.bug ||
      seen.line !== v.line ||
      seen.actual !== v.actual
    )
      return "fail";
  }
  return a.cap === p.cap && a.input === p.input && a.expected === p.expected ? "pass" : "fail";
}
