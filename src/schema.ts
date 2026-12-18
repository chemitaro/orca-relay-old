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
export const dailySchemas = {
  ...tools,
  claim_task: z.union([tools.claim_task, reference]),
  get_receipt: z.union([tools.get_receipt, reference]),
  post_message: z.union([post, simplePost]),
};
export const dailyDefinitions = definitions.map((item) => ({
  ...item,
  inputSchema: z.toJSONSchema(dailySchemas[item.name as keyof typeof dailySchemas], {
    io: "input",
  }),
}));
