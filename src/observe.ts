import type { DatabaseSync } from "node:sqlite";

export type Probe =
  "200" | "503" | "other" | "timeout" | "connect_error" | "child_exit" | "unknown";
type Event =
  | "poll"
  | "tick"
  | "age"
  | "probe"
  | "closure"
  | "idle"
  | "join"
  | "owner"
  | "hash"
  | "show"
  | "chats"
  | "listen"
  | "commit"
  | "close"
  | "admin"
  | "stop";
type Value =
  | Probe
  | boolean
  | null
  | "failure"
  | "recovered"
  | "stale"
  | "probe"
  | "exit"
  | "stop"
  | "manual"
  | "supervisor"
  | "attach"
  | "subscription"
  | "limit"
  | "delivery"
  | "shutdown"
  | "received"
  | "sent"
  | "disconnect"
  | "mismatch";
export type RecordEvent = (event: Event, value: Value, ms?: number | null) => void;

export function observations(sql: DatabaseSync, wall: () => number, mono: () => number) {
  const queue: string[] = [];
  let missing = false,
    scheduled: NodeJS.Immediate | undefined;
  function flush() {
    if (scheduled) clearImmediate(scheduled);
    scheduled = undefined;
    if (!queue.length) return;
    try {
      sql.exec("SAVEPOINT diagnostic");
      try {
        let seq = Number(sql.prepare("SELECT max(seq) n FROM observations").get()?.n);
        const insert = sql.prepare("INSERT INTO observations VALUES(?,?)");
        for (const data of queue) {
          if (seq % 1024 === 0)
            sql.prepare("DELETE FROM observations WHERE seq<=?").run(seq - 1024);
          insert.run(++seq, data);
        }
        sql.exec("RELEASE diagnostic");
      } catch {
        sql.exec("ROLLBACK TO diagnostic; RELEASE diagnostic");
        missing = true;
      }
    } catch {
      missing = true;
    } finally {
      queue.length = 0;
    }
  }
  const record: RecordEvent = (event, value, ms = null) => {
    try {
      if (queue.length >= 256) {
        missing = true;
        return;
      }
      const data = JSON.stringify({
        utc: wall(),
        mono: Math.floor(mono()),
        event,
        value,
        ms: ms === null ? null : Math.max(0, Math.floor(ms)),
        missing,
      });
      if (Buffer.byteLength(data) > 512) {
        missing = true;
        return;
      }
      queue.push(data);
      missing = false;
      scheduled ??= setImmediate(flush);
    } catch {
      missing = true;
    }
  };
  return { record, flush };
}
