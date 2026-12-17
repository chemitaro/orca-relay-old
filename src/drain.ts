import { createHash } from "node:crypto";
import { check, type Ledger } from "./ledger.ts";
import { ensureSubscriptions } from "./webhook.ts";

function quarantine(db: Ledger) {
  db.tx(() => {
    ensureSubscriptions(db);
    db.sql.exec(
      "UPDATE jobs SET state='held',reason='stopped' WHERE state IN ('queued','sending');UPDATE subscriptions SET state='off',box='',revision=revision+1 WHERE state!='off'",
    );
  });
}
const hash = (raw: string) => createHash("sha256").update(raw).digest("hex");
export function lifecycle(db: Ledger, raw: string, closeBot: () => void, closeDot: () => void) {
  db.tx(() => {
    db.sql.exec("CREATE TABLE owner(config TEXT,pid INTEGER)");
    db.sql.prepare("INSERT INTO owner VALUES(?,?)").run(hash(raw), process.pid);
  });
  let phase: "active" | "drain" | "stop" = "active";
  function drain() {
    if (phase !== "active") return;
    phase = "drain";
    closeBot();
    quarantine(db);
  }
  function stop() {
    if (phase === "stop") return;
    try {
      drain();
    } finally {
      phase = "stop";
      closeDot();
    }
  }
  return { drain, stop, state: () => phase };
}

import { z } from "zod";
import { monitor } from "./monitor.ts";

const cleared = z.strictObject({
  subscription: z.literal(true),
  tunnel: z.literal(true),
  computers: z.literal(true),
  credentials: z.literal(true),
  finished: z.literal(true),
  reconciled: z.literal(true),
});
export function recover(
  db: Ledger,
  raw: string,
  alive: (pid: number) => boolean,
  remove: () => void,
) {
  try {
    const owner = db.sql.prepare("SELECT config,pid FROM owner").get();
    check(
      owner &&
        owner.config === hash(raw) &&
        typeof owner.pid === "number" &&
        owner.pid > 0 &&
        !alive(owner.pid),
    );
    quarantine(db);
  } catch (e) {
    db.close();
    throw e;
  }
  return {
    jobs: () => db.jobs(),
    notices: () => monitor(db),
    stop: () => db.close(),
    withdraw(input: unknown) {
      cleared.parse(input);
      check(db.sql.isOpen);
      db.close();
      remove();
    },
  };
}
