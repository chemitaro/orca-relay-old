import assert from "node:assert/strict";
import test from "node:test";
import { budget } from "../src/budget.ts";
import { prepare } from "../src/trial.ts";
import { fixture } from "./fixture.ts";
import { files, now, sample } from "./trial.ts";

test("T-02 manual, retry and concurrent final launch share irreversible slots", async (t) => {
  const { db } = fixture(t);
  const f = files({ ...sample, launches: 17 });
  const b = budget(
    db,
    prepare(f, now),
    f,
    () => now,
    () => 0,
  );
  let calls = 0;
  const act = () => ++calls;
  b.reserve("a", "manual", act);
  assert.throws(() => b.reserve("a", "manual", act));
  assert.throws(() =>
    b.reserve("b", "post", () => {
      act();
      throw Error();
    }),
  );
  const out = await Promise.allSettled(
    ["retry", "run"].map(async (id) => b.reserve(id, id === "retry" ? "post" : "run", act)),
  );
  assert.equal(out.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(calls, 3);
});
test("T-02 clocks, limits, revocation and irreversible read limit", (t) => {
  for (const patch of [
    { approved: sample.end - 14 * 86400000 - 1 },
    { end: sample.end + 1 },
    { cents: 2001 },
    { cents: 2000, forecast: 1001 },
  ])
    assert.throws(() => prepare(files({ ...sample, ...patch }), now));
  for (const reason of [
    "wall",
    "mono",
    "back",
    "cost",
    "forecast",
    "orca",
    "changed",
    "read",
    "unknown",
    "extra",
  ]) {
    const { db } = fixture(t);
    const f = files({ ...sample, approved: sample.end - 14 * 86400000, reads: 3, cents: 2000 });
    let w = now,
      m = 0;
    const b = budget(
      db,
      prepare(f, w),
      f,
      () => w,
      () => m,
    );
    b.reserve("four", "read", () => {});
    if (reason === "read") b.reserve("five", "read", () => {});
    else if (reason === "wall") w = sample.end - 600000;
    else if (reason === "mono") m = 10200000;
    else if (reason === "back") w--;
    else if (reason === "changed") f.values.set("trial.json", "{}");
    else
      b.usage({
        at: w,
        cents: reason === "cost" ? 2001 : 2000,
        forecast: reason === "forecast" ? 1001 : 0,
        orca: reason === "orca" ? 1 : 0,
        confirmed: reason !== "unknown",
        extra: reason === "extra" ? 20 : 0,
        extraReads: 0,
      });
    assert.notEqual(b.state(), "active", reason);
    assert.throws(() => b.reserve("six", "read", () => {}));
    w = now;
    m = 0;
    assert.notEqual(b.state(), "active");
  }
});
