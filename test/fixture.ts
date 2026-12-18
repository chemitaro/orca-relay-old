import { existsSync, mkdtempSync, rmSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { check, Ledger } from "../src/ledger.ts";
export function fixtureCheck(path: string) {
  if (!existsSync(path)) return;
  return (sql: DatabaseSync) => {
    check(sql.prepare("SELECT 1 FROM sqlite_schema WHERE name='messages'").get());
    return () => {};
  };
}
export function fixture(t: TestContext, profile?: "daily" | "trial") {
  const dir = mkdtempSync("../.workbench/tests/db-");
  const clock = { ms: 1000 };
  const config = {
    id: "trial",
    tenant: "group",
    conversation: "room",
    generation: 1,
    scope: "edition",
    range: "sample",
    until: 9000000,
    due: 6000000,
    active: true,
    orca: { connection: "local", producer: "sender", subject: "bot", read: true, write: true },
    dot: { connection: "remote", producer: "worker", subject: "parent", read: true, write: true },
  };
  const open = () => {
    const db = new Ledger(
      `${dir}/data`,
      () => config,
      () => clock.ms,
      fixtureCheck(`${dir}/data`),
      undefined,
      profile,
    );
    t.after(() => db.close());
    return db;
  };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { open, clock, config, db: open() };
}
export const msg = {
  kind: "message",
  text: "example",
  context_ref: "trial",
  client_msg_id: "one",
} as const;
