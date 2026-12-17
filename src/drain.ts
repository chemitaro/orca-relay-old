import { createHash } from "node:crypto";
import { check, type Ledger } from "./ledger.ts";
import { databaseFiles } from "./trial.ts";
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
type Identity = (name: string) => string | undefined;
const owned = ["forwarder", "bot", "seal", ...databaseFiles];
export function lifecycle(
  db: Ledger,
  raw: string,
  closeBot: () => void,
  closeDot: () => void,
  identity?: Identity,
) {
  db.tx(() => {
    db.sql.exec("CREATE TABLE originals(name TEXT PRIMARY KEY, fingerprint TEXT)");
    if (identity)
      for (const name of owned) {
        const id = identity(name);
        if (id !== undefined)
          db.sql.prepare("INSERT INTO originals VALUES(?,?)").run(name, hash(id));
        else check(databaseFiles.slice(1).includes(name));
      }
    db.sql.exec("CREATE TABLE owner(config TEXT,pid INTEGER)");
    db.sql.prepare("INSERT INTO owner VALUES(?,?)").run(hash(raw), process.pid);
  });
  let phase: "active" | "drain" | "stop" = "active";
  function drain() {
    if (phase !== "active") return;
    phase = "drain";
    try {
      closeBot();
      quarantine(db);
    } catch (error) {
      phase = "stop";
      closeDot();
      throw error;
    }
  }
  function stop() {
    if (phase === "stop") return;
    drain();
    phase = "stop";
    closeDot();
  }
  function claimAttachment(id: string | undefined) {
    if (identity) {
      check(id && id === identity("attach.json"));
      db.sql.prepare("INSERT INTO originals VALUES(?,?)").run("attach.json", hash(id));
    }
  }
  return { claimAttachment, drain, stop, state: () => phase };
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
export function verifyOwner(
  sql: Ledger["sql"],
  raw: string,
  alive: (pid: number) => boolean,
  identity?: Identity,
) {
  const owners = sql.prepare("SELECT config,pid FROM owner LIMIT 2").all();
  check(
    owners.length === 1 && !sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='trial'").get(),
  );
  const owner = owners[0];
  check(
    owner &&
      owner.config === hash(raw) &&
      typeof owner.pid === "number" &&
      Number.isSafeInteger(owner.pid) &&
      owner.pid > 0 &&
      owner.pid <= 2147483647 &&
      alive(owner.pid) === false,
  );

  if (identity) {
    for (const name of databaseFiles) {
      const id = identity(name);
      if (name === databaseFiles[0]) check(id);
      if (id !== undefined)
        check(
          sql.prepare("SELECT fingerprint FROM originals WHERE name=?").get(name)?.fingerprint ===
            hash(id),
        );
    }
  }
  const pid = owner.pid;
  return () => check(alive(pid) === false);
}
export function recover(
  db: Ledger,
  raw: string,
  alive: (pid: number) => boolean,
  remove: () => void,
  identity?: Identity,
) {
  try {
    verifyOwner(db.sql, raw, alive);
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
      if (identity)
        for (const name of [...owned, "attach.json"]) {
          const id = identity(name);
          if (id !== undefined)
            check(
              db.sql.prepare("SELECT fingerprint FROM originals WHERE name=?").get(name)
                ?.fingerprint === hash(id),
            );
        }
      db.close();
      remove();
    },
  };
}
