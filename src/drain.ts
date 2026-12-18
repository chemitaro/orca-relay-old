import { createHash } from "node:crypto";
import { check, type Ledger } from "./ledger.ts";
import { tools } from "./schema.ts";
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
export const managementFiles = [
  "admin",
  "client-key",
  "client.json",
  "daemon.json",
  "operation.json",
];
const owned = ["forwarder", "bot", "seal", ...databaseFiles];
export function lifecycle(
  db: Ledger,
  raw: string,
  closeBot: () => void,
  closeDot: () => void,
  identity?: Identity,
  resume = false,
) {
  if (!resume)
    db.tx(() => {
      db.sql.exec("CREATE TABLE originals(name TEXT PRIMARY KEY, fingerprint TEXT)");
      if (identity)
        for (const name of db.profile ? [...owned, "receiver"] : owned) {
          const id = identity(name);
          if (id !== undefined)
            db.sql.prepare("INSERT INTO originals VALUES(?,?)").run(name, hash(id));
          else check(databaseFiles.slice(1).includes(name));
        }
      db.sql.exec("CREATE TABLE owner(config TEXT,pid INTEGER)");
      db.sql.prepare("INSERT INTO owner VALUES(?,?)").run(hash(raw), process.pid);
    });
  let phase: "active" | "receipt_only" | "drain" | "stop" = "active";
  function receiptOnly() {
    check(phase === "active");
    phase = "receipt_only";
    try {
      closeBot();
      db.tx(() => {
        db.sql.exec(
          "UPDATE jobs SET state='held',reason='stopped' WHERE state IN ('queued','sending')",
        );
      });
    } catch (error) {
      stop();
      throw error;
    }
  }
  function drain() {
    if (phase === "receipt_only") {
      phase = "stop";
      try {
        quarantine(db);
      } finally {
        closeDot();
      }
      return;
    }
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
    if (phase === "receipt_only") return drain();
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
  return {
    claimAttachment,
    receiptOnly,
    drain,
    stop,
    state: () => phase,
    receipt(input: unknown) {
      check(phase === "stop");
      return stoppedReceipt(db, raw, identity, input);
    },
  };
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
function stoppedReceipt(db: Ledger, raw: string, identity: Identity | undefined, input: unknown) {
  const { side, ...key } = z
    .object({ side: z.enum(["orca", "dot"]) })
    .passthrough()
    .parse(input);
  const query = tools.get_receipt.parse(key);
  const { end, reconciliation: grant } = z
    .object({
      contract: z.literal(1),
      end: z.int(),
      reconciliation: z.strictObject({ approved: z.literal(true), from: z.int(), until: z.int() }),
    })
    .parse(JSON.parse(raw));
  const r = db.current();
  function authorize() {
    const now = db.now();
    check(identity && now >= grant.from && now < grant.until && now < end && r.until === end);
    check(db.sql.prepare("SELECT config FROM owner").get()?.config === hash(raw));
    for (const name of databaseFiles) {
      const file = identity(name);
      if (name === databaseFiles[0]) check(file);
      if (file)
        check(
          db.sql.prepare("SELECT fingerprint FROM originals WHERE name=?").get(name)
            ?.fingerprint === hash(file),
        );
    }
  }
  authorize();
  const m = query.message_id
    ? db.find("id=?", query.message_id)
    : db.find(
        "tenant=? AND producer=? AND key=?",
        r.tenant,
        r[side].producer,
        query.client_msg_id as string,
      );
  check(m && m.from === side && JSON.stringify(m.registration) === JSON.stringify(r));
  const {
    delivery,
    held_reason,
    queued,
    target_admitted,
    callback_accepted,
    fetch,
    display,
    question,
  } = db.evidenceFor(m);
  check(["accepted", "held"].includes(String(delivery)));
  const expected =
    side === "dot" ? { target_admitted, fetch, display } : { callback_accepted, fetch };
  const missing = Object.entries(expected)
    .filter(([, at]) => at === null)
    .map(([kind]) => kind);
  authorize();
  return { phase: "stop", delivery, held_reason, queued, ...expected, question, missing };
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
    if (db.profile !== "daily") quarantine(db);
  } catch (e) {
    db.close();
    throw e;
  }
  return {
    receipt(input: unknown) {
      verifyOwner(db.sql, raw, alive, identity);
      return stoppedReceipt(db, raw, identity, input);
    },
    jobs: () => db.jobs(),
    notices: () => monitor(db),
    stop: () => db.close(),
    withdraw(input: unknown) {
      cleared.parse(input);
      check(db.sql.isOpen);
      if (identity)
        for (const name of [
          ...owned,
          "attach.json",
          ...(db.profile ? ["receiver"] : []),
          ...(db.profile === "daily" ? managementFiles : []),
        ]) {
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
