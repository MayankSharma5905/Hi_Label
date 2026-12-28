import { CONDITION_IDS, sortHealthIssues } from "@/lib/healthRules";
import { readJson, route } from "@/lib/http";
import { EXTRACT_HEALTH, REACTION_REQUEST, assistantPrompt, summaryRequest } from "@/lib/prompts";
import { converse, extractJson } from "@/lib/sarvam";
import { ChatRequest, HealthExtract, type ChatResponse } from "@/lib/schemas";

const SHAPE = {
  type: "object",
  properties: {
    // Restating the message first makes the model far more reliable at filling the lists.
    statement: { type: "string" },
    conditions: { type: "array", items: { type: "string", enum: CONDITION_IDS } },
    other: { type: "array", items: { type: "string" } },
    foods: {
      type: "array",
      items: {
        type: "object", required: ["name", "trouble", "words"], additionalProperties: false,
        properties: { name: { type: "string" }, trouble: { type: "string" }, words: { type: "array", items: { type: "string" } } },
      },
    },
    reactionNow: { type: "boolean" },
  },
  required: ["statement", "conditions", "other", "foods", "reactionNow"],
  additionalProperties: false,
};

export const POST = route(async (req) => {
  const body = await readJson(req, ChatRequest);
  let reactionNow = false;
  if (body.message) {
    // Two different models, combined: a missed allergy is worse than an extra chip, which the user can remove.
    const { message } = body;
    const settled = await Promise.allSettled(
      (["gemma4", "sarvam-105b-conversations"] as const).map((model) => extractJson(model, HealthExtract, SHAPE, EXTRACT_HEALTH, message)));
    const answers = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
    if (!answers.length) throw (settled[0] as PromiseRejectedResult).reason;
    Object.assign(body, sortHealthIssues(
      [...body.conditions, ...answers.flatMap((a) => a.conditions)],
      [...body.other, ...answers.flatMap((a) => a.other)],
      answers.flatMap((a) => a.foods), body.foods));
    reactionNow = answers.some((a) => a.reactionNow);
  }
  const question = (body.message ?? summaryRequest(body.label)) + (reactionNow ? REACTION_REQUEST : "");
  const reply = await converse(assistantPrompt(body, reactionNow), [
    // Chat history must open with the user, and the app's history opens with our summary.
    ...(body.history.length ? [{ role: "user" as const, content: summaryRequest(body.label) }, ...body.history.slice(-12)] : []),
    { role: "user", content: question },
  ]);
  return Response.json({ reply, conditions: body.conditions, other: body.other, foods: body.foods, reactionNow } satisfies ChatResponse);
});
