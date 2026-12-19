import type { Ledger } from "./ledger.ts";
import type { Side } from "./mcp.ts";

export function readReceipt(db: Ledger, side: Side, input: unknown) {
  return receiptResult(() => db.receipt(side, input));
}
export function receiptResult<T>(read: () => T) {
  try {
    return read();
  } catch (error) {
    // Only lock contention is transient. Never expose SQLite diagnostics.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_SQLITE_ERROR" &&
      "errcode" in error &&
      typeof error.errcode === "number" &&
      [5, 6].includes(error.errcode & 255)
    )
      return { code: "unavailable" } as const;
    throw error;
  }
}

const pending = new WeakMap<Request, () => void>();
const replies = new WeakMap<Response, () => void>();
export function written(response: Response) {
  replies.get(response)?.();
}
export function disconnected(request: Request) {
  pending.get(request)?.();
}

type Reason = "denied" | "unavailable" | "ok";
export function receiptJournal(db: Ledger, failed?: () => void) {
  ensureTransitions(db);
  const insert = db.sql.prepare(
    "INSERT INTO transitions(operation,kind,stage,reason) VALUES(?,?,?,?)",
  );
  return (request: Request) => {
    const operation = db.tx(() => {
      const { lastInsertRowid } = insert.run(null, "http", "received", null);
      db.sql.prepare("UPDATE transitions SET operation=seq WHERE seq=?").run(lastInsertRowid);
      return lastInsertRowid;
    });
    let renewal = false;
    function note(stage: string, reason: string) {
      db.sql
        .prepare(
          "INSERT INTO transitions(operation,kind,stage,reason,utc) VALUES(?,'renewal',?,?,?)",
        )
        .run(operation, stage, reason, db.now());
    }
    let done = false;
    let kind = "http";
    function record(stage: string, reason: Reason | null) {
      try {
        insert.run(operation, kind, stage, reason);
      } catch (error) {
        if (!failed) throw error;
        failed();
        if (stage === "checked") throw error;
      }
    }
    function finish(stage: "written" | "disconnected") {
      if (done) return;
      done = true;
      pending.delete(request);
      if (db.sql.isOpen) {
        if (renewal && stage === "disconnected")
          try {
            note("reply", "disconnected");
          } catch {
            unavailable();
            failed?.();
          }
        record(stage, null);
      }
    }
    const disconnect = () => finish("disconnected");
    pending.set(request, disconnect);
    return {
      disconnect,
      operation,
      renewal(stage: string, reason: string) {
        renewal = true;
        note(stage, reason);
      },
      shape(stage: "invalid" | "denied", reason: string) {
        if (done) return;
        try {
          insert.run(operation, "receipt_shape", stage, reason);
        } catch (error) {
          failed?.();
          throw error;
        }
      },
      checked(method: string, reason: Reason) {
        kind = method === "get_receipt" || method === "post_message" ? method : "other";
        if (!done) record("checked", reason);
      },
      reply(response: Response) {
        replies.set(response, () => finish("written"));
        return response;
      },
    };
  };
}

export function ensureTransitions(db: Ledger) {
  db.sql.exec(
    "CREATE TABLE IF NOT EXISTS transitions(seq INTEGER PRIMARY KEY,operation INTEGER,kind TEXT,stage TEXT,reason TEXT,utc INTEGER)",
  );
}

export function unavailable() {
  process.stderr.write("renewal_record_unavailable\n");
}
