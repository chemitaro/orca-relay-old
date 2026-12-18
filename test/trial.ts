export const now = 1800000000000;
export const sample = {
  mode: "b",
  enabled: true,
  approvals: Array(7).fill(true),
  approved: now - 1000,
  start: now,
  end: now + 10800000,
  due: now + 3600000,
  cents: 0,
  forecast: 0,
  launches: 0,
  reads: 0,
  confirmed: true,
  exclusive: true,
  trial: "demo",
  sha: "a".repeat(40),
  owner: "owner",
  connection: "dedicated",
  range: "workspace",
  generation: 1,
  scope: "revision",
  context: "x".repeat(32),
  dotPort: 5501,
  botPort: 5502,
  origin: "https://trial.invalid",
  executable: "/mock/orca",
  version: "1.4.313",
  forwarder: "forwarder",
  bot: "bot",
  seal: "seal",
};
export function files(config: unknown = sample) {
  const values = new Map([
    ["trial.json", JSON.stringify(config)],
    ...["forwarder", "bot", "seal"].map((k, i): [string, string] => [
      k,
      Buffer.alloc(32, i + 1).toString("base64"),
    ]),
  ]);
  return {
    values,
    read: (name: string) => {
      const v = values.get(name);
      if (v === undefined) throw Error("private");
      return v;
    },
    fresh: () => !Array.from(values.keys()).some((k) => k.startsWith("ledger.sqlite3")),
  };
}

import { directMapping } from "./raw.ts";
export function directFiles(patch: Record<string, unknown> = {}) {
  const { version, ...base } = sample;
  const f = files({
    ...base,
    profile: "trial",
    preparation: now,
    end: now + 7200000,
    cutoff: now + 5400000,
    approvalUntil: sample.end,
    keyUntil: sample.end,
    launchLimit: 20,
    retryLimit: 2,
    costLimit: 2000,
    forecastLimit: 3000,
    remainingLaunches: 14,
    retentionUntil: sample.end,
    approval: "trial",
    cleanupOwner: "owner",
    receiver: "receiver",
    tool: "shell",
    contract: 1,
    executableHash: "b".repeat(64),
    reconciliation: { approved: true, from: now, until: now + 7200000 },
    ...patch,
  });
  f.values.set(
    "attach.json",
    JSON.stringify({ ...directMapping, trial: sample.context, range: sample.range }),
  );
  f.values.set("receiver", Buffer.alloc(32, 4).toString("base64"));
  return { ...f, executableHash: () => "b".repeat(64) };
}
