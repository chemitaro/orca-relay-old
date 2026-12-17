import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { inflateSync } from "node:zlib";

function read(files: Map<string, Buffer>, sha: string, type: string) {
  const data = files.get(`.git/objects/${sha.slice(0, 2)}/${sha.slice(2)}`);
  assert.ok(data);
  const raw = inflateSync(data);
  assert.equal(createHash("sha1").update(raw).digest("hex"), sha);
  const i = raw.indexOf(0),
    body = raw.subarray(i + 1);
  assert.equal(raw.subarray(0, i).toString(), `${type} ${body.length}`);
  return body;
}
export function tree(files: Map<string, Buffer>, sha: string, parent?: string) {
  const commit = read(files, sha, "commit").toString();
  assert.equal(commit.match(/^parent (.*)$/m)?.[1], parent);
  let data = read(files, commit.slice(5, 45), "tree");
  const result = new Map<string, string>();
  while (data.length) {
    const i = data.indexOf(0);
    assert.ok(i > 0);
    const path = data
      .subarray(0, i)
      .toString()
      .match(/^100644 ([a-z.]+)$/)?.[1];
    assert.ok(path);
    result.set(path, read(files, data.subarray(i + 1, i + 21).toString("hex"), "blob").toString());
    data = data.subarray(i + 21);
  }
  return result;
}
