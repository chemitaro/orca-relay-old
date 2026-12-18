export const mapping = {
  trial: "trial",
  generation: 1,
  runtimeId: "runtime",
  range: "sample",
  bot: "test-bot",
  chat: "non-home",
  automation: "12345678-1234-4123-8123-123456789abc",
  updatedAt: 123,
  prompt: "新着一覧から未処理分だけを取得し、この会話に出所・ID・本文を表示する。",
  exclusive: true,
  isolated: true,
  connected: true,
  home: false,
};
export function cli(args: string[]) {
  const m = mapping;
  return JSON.stringify({
    ok: true,
    id: "rpc",
    _meta: { runtimeId: m.runtimeId },
    result:
      args[1] === "show"
        ? {
            automation: {
              id: m.automation,
              updatedAt: m.updatedAt,
              prompt: m.prompt,
              enabled: false,
              precheck: null,
              executionTargetType: "local",
              bot: { botId: m.bot, runsIn: "chat", chat: { sessionId: m.chat }, resultsTo: "none" },
            },
          }
        : {
            runId: "accepted",
            run: {
              id: "accepted",
              automationId: m.automation,
              trigger: "manual",
              status: "pending",
              chatSessionId: m.chat,
            },
          },
  });
}

import { directPrompt } from "../src/target.ts";
export const directMapping = {
  trial: "trial",
  generation: 1,
  runtimeId: "runtime",
  range: "sample",
  bot: "test-bot",
  chat: "non-home",
  automation: mapping.automation,
  name: "receiver",
  agent: "agent",
  workspaceId: "workspace",
  exclusive: true,
  connected: true,
  home: false,
  direct: true,
  expected: {
    id: mapping.automation,
    name: "disabled",
    prompt: directPrompt,
    agentId: "agent",
    workspaceId: "workspace",
    executionTargetType: "local",
    executionTargetId: "local",
    schedulerOwner: "local_host_service",
    projectId: "",
    workspaceMode: "existing",
    baseBranch: null,
    reuseSession: false,
    enabled: false,
    precheck: null,
    createdAt: 1,
    timezone: "UTC",
    rrule: "FREQ=DAILY",
    dtstart: 1,
    missedRunPolicy: "run_once_within_grace",
    missedRunGraceMinutes: 1,
    bot: { botId: "test-bot", runsIn: "chat", chat: { sessionId: "non-home" }, resultsTo: "none" },
  },
};
export function directCli(args: string[]) {
  return {
    id: "rpc",
    ok: true,
    _meta: { runtimeId: "runtime" },
    result:
      args[1] === "show"
        ? {
            owner: { selector: { kind: "self" } },
            automation: { ...structuredClone(directMapping.expected), updatedAt: 1, nextRunAt: 2 },
          }
        : { bot: "receiver", chats: [{ id: "non-home", home: false, closed: false, self: false }] },
  };
}
