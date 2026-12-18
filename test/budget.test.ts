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
test("T-02 clocks, limits and revocation also block reads", (t) => {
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
    if (reason === "wall") w = sample.end - 600000;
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

test("T-14 invalid read increments stop usage without changing any totals", (t) => {
  for (const extraReads of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER]) {
    const { db } = fixture(t);
    const f = files({ ...sample, reads: 5 });
    const b = budget(
      db,
      prepare(f, now),
      f,
      () => now,
      () => 0,
    );
    assert.equal(b.state(), "active");
    const before = b.totals();
    assert.equal(
      b.usage({ at: now, cents: 1, forecast: 0, orca: 0, confirmed: true, extra: 1, extraReads }),
      "stop",
    );
    assert.deepEqual(b.totals(), before);
    assert.throws(() => b.reserve("later", "read", () => {}));
  }
});

test("T-14 a read overflow leaves its operation ID and launch capacity available", (t) => {
  const { db } = fixture(t);
  const f = files({ ...sample, reads: Number.MAX_SAFE_INTEGER - 1 });
  const b = budget(
    db,
    prepare(f, now),
    f,
    () => now,
    () => 0,
  );
  b.reserve("last", "read", () => {});
  assert.equal(b.totals().reads, Number.MAX_SAFE_INTEGER);
  let calls = 0;
  assert.throws(() => b.reserve("next", "read", () => ++calls));
  assert.equal(calls, 0);
  b.reserve("next", "manual", () => ++calls);
  assert.equal(calls, 1);
  assert.equal(b.totals().reads, Number.MAX_SAFE_INTEGER);
  assert.equal(b.totals().launches, 1);
  assert.equal(b.state(), "active");
});
test("T-02 deadline during last reservation prevents the write", (t) => {
  const { db } = fixture(t);
  const f = files({ ...sample, launches: 19 });
  let ms = now,
    reads = 0,
    writes = 0;
  const b = budget(
    db,
    prepare(f, now),
    f,
    () => {
      if (++reads === 3) ms = sample.end - 600000;
      return ms;
    },
    () => 0,
  );
  assert.throws(() => b.reserve("last", "post", () => writes++));
  assert.equal(writes, 0);
  assert.equal(b.state(), "stop");
});

for (const kind of ["run", "post"] as const)
  test(`T-18 ${kind} reservation cannot be reentered or reused`, async (t) => {
    const { db } = fixture(t);
    const f = files({ ...sample, launches: 18 });
    const b = budget(
      db,
      prepare(f, now),
      f,
      () => now,
      () => 0,
    );
    let starts = 0;
    b.reserve("first", kind, () => {
      assert.throws(() => b.reserve("nested", kind, () => starts++));
    });
    const pending = b.reserve("last", kind, async () => {
      starts++;
      await Promise.resolve();
      assert.equal(b.state(), "stop");
    });
    assert.equal(b.state(), "stop");
    assert.throws(() => b.reserve("later", kind, () => starts++));
    await pending;
    assert.equal(starts, 1);
    assert.equal(b.totals().launches, 20);
  });

import { directBudget } from "../src/limits.ts";
import { prepareDirect } from "../src/trial.ts";
import { directFiles } from "./trial.ts";

test("T-09 preexisting use and short keys fail before start; the final slot never returns", (t) => {
  for (const patch of [
    { launches: 9 },
    { keyUntil: now + 60000 },
    { retryLimit: 3 },
    { reads: 1 },
    { approvalUntil: now + 60000 },
  ]) {
    assert.throws(() => prepareDirect(directFiles(patch), now));
  }
  const { db, clock } = fixture(t, "trial");
  clock.ms = now;
  const { config } = prepareDirect(directFiles(), now);
  const b = directBudget(
    db,
    config,
    () => clock.ms - now,
    () => true,
  );
  let calls = 0;
  const write = () => {
    calls++;
  };
  b.reserve("first", "retry", write);
  b.reserve("second", "retry", write);
  for (let i = 2; i < 20; i++) b.reserve(String(i), "manual", write);
  assert.throws(() => b.reserve("extra", "manual", write));
  assert.equal(calls, 20);
  assert.equal(b.state(), "stop");
});
test("T-09 daily warnings survive checks and expiry closes before any later write", (t) => {
  const { db, clock } = fixture(t, "daily");
  clock.ms = now;
  const { config } = prepareDirect(directFiles({ profile: "daily", launchLimit: 30 }), now);
  const b = directBudget(
    db,
    config,
    () => clock.ms - now,
    () => true,
  );
  b.warn(now + 600000);
  b.warn(now + 600000);
  assert.equal(b.notices().filter((x) => x.kind === "subscription").length, 1);
  b.usage({ at: now, cents: 100, forecast: 100, extra: 1, orca: 0, confirmed: true });
  assert.equal(b.totals().launches, 1);
  clock.ms = config.keyUntil;
  assert.equal(b.state(), "stop");
  assert.throws(() => b.reserve("late", "run", () => {}));
});

import { trialWindow } from "../src/limits.ts";

test("T-09 subscription cannot be extended by renewal or admit the equal boundary", (t) => {
  const { db, clock } = fixture(t, "trial");
  clock.ms = now;
  const { config } = prepareDirect(directFiles(), now);
  const check = trialWindow(db, config);
  assert.equal(trialWindow(db, config)(now + 48 * 60000), false);
  assert.equal(check(now + 48 * 60000 + 1), true);
  clock.ms++;
  assert.equal(check(now + 60 * 60000), true);
  clock.ms = now + 3 * 60000;
  assert.equal(check(now + 60 * 60000), false);
});
