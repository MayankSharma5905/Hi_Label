import { z } from "zod";
import { Food, MAX_FOODS } from "./foods";
import { CONDITION_IDS } from "./healthRules";
import { LANGUAGE_CODES } from "./languages";

const amount = z.number().nonnegative().nullable();

/** What the model extracts from the label text. */
export const StructuredLabel = z.object({
  isFoodLabel: z.boolean(),
  ingredients: z.array(z.string().max(300)).max(150),
  mayContain: z.array(z.string().max(300)).max(40),
  nutrition: z.object({
    basis: z.enum(["per_100g", "per_100ml", "per_serving", "unknown"]),
    totalSugarsG: amount,
    saturatedFatG: amount,
    transFatG: amount,
    sodiumMg: amount,
  }),
});

export const Label = StructuredLabel.extend({ text: z.string().min(1).max(12000) });
export type Label = z.infer<typeof Label>;

export const HealthExtract = z.object({
  conditions: z.array(z.enum(CONDITION_IDS)),
  other: z.array(z.string().max(80)).max(10),
  foods: z.array(z.object({ name: z.string(), trouble: z.string(), words: z.array(z.string()) })).default([])
    // A food the user only asked about is not one to warn about from now on.
    .transform((list) => list.filter((f) => /\p{L}/u.test(f.trouble) && !/^(?:none|null|n\/a)\b/i.test(f.trouble.trim()))),
  reactionNow: z.boolean(),
});

export const StructureRequest = z.object({ text: z.string().trim().min(10).max(12000) });

export const Turn = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) });
export type Turn = z.infer<typeof Turn>;

export const ChatRequest = z.object({
  language: z.enum(LANGUAGE_CODES),
  label: Label,
  conditions: z.array(z.enum(CONDITION_IDS)).max(20),
  other: z.array(z.string().max(80)).max(10),
  /** Foods the user named that have no rule of their own. */
  foods: z.array(Food).max(MAX_FOODS).default([]),
  history: z.array(Turn).max(40),
  /** Missing on the first call, which asks for the spoken summary. */
  message: z.string().trim().min(1).max(1000).optional(),
});
export type ChatRequest = z.infer<typeof ChatRequest>;

export interface ChatResponse {
  reply: string;
  conditions: ChatRequest["conditions"];
  other: string[];
  foods: Food[];
  reactionNow: boolean;
}

export interface ScanResponse {
  text: string;
  unclear: boolean;
  /** Words the two readers disagree on. */
  doubts: string[];
}

export const SpeakRequest = z.object({ language: z.enum(LANGUAGE_CODES), text: z.string().trim().min(1).max(6000) });

/** Parses model output, accepting a ```json fence. Throws if it is not the expected shape. */
export function parseModelJson<T>(schema: z.ZodType<T>, content: string): T {
  const body = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return schema.parse(JSON.parse(body));
}
