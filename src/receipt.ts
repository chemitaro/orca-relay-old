import type { Ledger } from "./ledger.ts";
import type { Side } from "./mcp.ts";

export function readReceipt(db: Ledger, side: Side, input: unknown) {
  try {
    return db.receipt(side, input);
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
export function receiptJournal(db: Ledger) {
  db.sql.exec(
    "CREATE TABLE transitions(seq INTEGER PRIMARY KEY,operation INTEGER,kind TEXT,stage TEXT,reason TEXT)",
  );
  const insert = db.sql.prepare(
    "INSERT INTO transitions(operation,kind,stage,reason) VALUES(?,?,?,?)",
  );
  return (request: Request) => {
    const operation = db.tx(() => {
      const { lastInsertRowid } = insert.run(null, "http", "received", null);
      db.sql.prepare("UPDATE transitions SET operation=seq WHERE seq=?").run(lastInsertRowid);
      return lastInsertRowid;
    });
    let done = false;
    let kind = "http";
    function finish(stage: "written" | "disconnected") {
      if (done) return;
      done = true;
      pending.delete(request);
      if (db.sql.isOpen) insert.run(operation, kind, stage, null);
    }
    const disconnect = () => finish("disconnected");
    pending.set(request, disconnect);
    return {
      disconnect,
      checked(method: string, reason: Reason) {
        kind = method === "get_receipt" || method === "post_message" ? method : "other";
        if (!done) insert.run(operation, kind, "checked", reason);
      },
      reply(response: Response) {
        replies.set(response, () => finish("written"));
        return response;
      },
    };
  };
}
