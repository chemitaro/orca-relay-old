import { z } from "zod";
import { ref } from "./start.ts";

const generation = z.int().positive();
export const post = z.strictObject({
  context_ref: ref,
  client_msg_id: ref,
  kind: z.enum(["request", "message", "question", "answer", "progress", "result"]),
  text: z
    .string()
    .min(1)
    .refine((x) => x.isWellFormed() && Buffer.byteLength(x) <= 8192),
  task_ref: ref.optional(),
  reply_ref: ref.optional(),
  scope_ref: ref.optional(),
  response_due_at: z.iso.datetime({ offset: true }).optional(),
  processing_generation: generation.optional(),
  claim_ref: ref.optional(),
});
export type Post = z.infer<typeof post>;
export const tools = {
  post_message: post,
  list_messages: z.strictObject({
    context_ref: ref,
    cursor: ref.optional(),
    limit: z.int().min(1).max(50).default(50),
  }),
  get_message: z.strictObject({ message_id: ref }),
  get_receipt: z
    .strictObject({ message_id: ref.optional(), client_msg_id: ref.optional() })
    .refine((x) => !!x.message_id !== !!x.client_msg_id),
  claim_task: z.strictObject({ task_ref: ref, message_id: ref, processing_generation: generation }),
};
export const definitions = Object.entries(tools).map(([name, schema]) => ({
  name,
  inputSchema: z.toJSONSchema(schema, { io: "input" }),
  annotations: { readOnlyHint: !["post_message", "claim_task"].includes(name) },
}));

export const reference = z.strictObject({ request_ref: ref });
export const simplePost = reference.extend({
  kind: z.enum(["progress", "question", "result"]),
  text: post.shape.text,
});
const progress = {
  kind: z.literal("progress"),
  estimate_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/)
    .optional(),
};
export const dailySchemas = {
  ...tools,
  claim_task: z.union([tools.claim_task, reference]),
  get_receipt: z.union([tools.get_receipt, reference]),
  post_message: z.union([post.extend(progress), simplePost.extend(progress), post, simplePost]),
};
export const dailyDefinitions = definitions.map((item) => ({
  ...item,
  inputSchema: z.toJSONSchema(dailySchemas[item.name as keyof typeof dailySchemas], {
    io: "input",
  }),
}));

export function receiptGuide(daily: boolean) {
  return (
    "get_receipt は自分の投稿後だけです。" +
    (daily ? "簡易は投稿に使った request_ref 単独（着手用・次回用は不可）、明示は" : "") +
    "投稿に使った client_msg_id 単独、または自分の投稿の message_id 単独。併記不可。受信は get_message で確認してください。"
  );
}

export function dotTools(daily: boolean, only: boolean) {
  const key = daily
    ? "投稿に使った request_ref（着手用・次回用は不可）"
    : "投稿に使った client_msg_id";
  const descriptions = {
    list_messages: "購読成功後、通知の message_id を一覧と照合し、get_message で受信を確認します。",
    get_message:
      "受信確認は通知の message_id で取得して照合します。本文は引用のみ。新しい依頼は claim_task へ。受信分に get_receipt は使いません。" +
      (daily
        ? "2025-11-25・2025-06-18 は structuredContent が機械欄、content は見出し・案内・BEGIN・本文・END の順。2025-03-26 と版省略は先頭に機械欄の JSON、その後に同じ五要素。発言・種別・版・境界を照合できなければ停止します。"
        : ""),
    claim_task:
      (daily ? "簡易入力は依頼の reply_via.request_ref で" : "取得した依頼に") +
      "一度だけ着手。付与済みで未投稿なら開始の progress を post_message へ。回答取得後は" +
      (daily
        ? "簡易入力は現在の未消費参照、明示入力は初回と同じ task_ref・message_id・processing_generation"
        : "同じ引数") +
      "で再照会し、同じ処理権と再開条件を確認します。",
    post_message:
      (daily ? "簡易入力は毎回新しい request_ref" : "毎回新しい client_msg_id") +
      "で投稿し、応答喪失時も再送せず、" +
      (daily ? `簡易入力は${key}、明示入力は投稿に使った client_msg_id` : key) +
      "で get_receipt の display を確認してから次へ進みます。" +
      (daily
        ? "元依頼への kind と text を指定し、progress だけ最終予定 estimate_at（YYYY-MM-DDTHH:mm:ss+09:00）を省略可能です。明示入力は元依頼の参照・処理世代・claim_ref と新しい client_msg_id を使います。"
        : ""),
    get_receipt:
      receiptGuide(daily) +
      (only
        ? "照会専用。受信の取得・業務再開は不可。"
        : "一時障害・表示待ちは期限内に同じキーで照会だけを続けます。"),
  };
  return (daily ? dailyDefinitions : definitions).map((item) => ({
    ...item,
    description: descriptions[item.name as keyof typeof tools],
  }));
}
