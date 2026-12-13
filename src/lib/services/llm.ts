import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { toJSONSchema as zodToJsonSchema, type z } from "zod";
import { AppError } from "../errors";
import type { GroundingChunk } from "../domain/social-creators";

/** Festival facts given to the model. USER_PROVIDED: edit here, the model is told not to add facts. */
export const festivalBrief = (touristTarget: number) =>
  [
    "Beach, Please! is a large hip-hop / trap / rap music festival on the Romanian Black Sea coast (Costinești, Romania).",
    "Nibiru and Beach, Please! marketing teams run this international campaign.",
    `Goal: ${touristTarget.toLocaleString("en-GB")} international tourists by 5 September 2027.`,
    "Do not state festival dates, ticket prices, line-up names or creator fees: they are not provided.",
  ].join("\n");

// models that accept server-side refusal fallbacks ("default" routes by refusal category)
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1", "claude-sonnet-5-5"]);

export const llmProvider = () => (process.env.LLM_PROVIDER?.trim() || "anthropic") as "anthropic" | "gemini";
export const llmModel = () =>
  llmProvider() === "gemini"
    ? geminiModel()
    : process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5";
export const llmConfigured = () => !!(llmProvider() === "gemini" ? process.env.GEMINI_API_KEY : process.env.ANTHROPIC_API_KEY);

let client: Anthropic | null = null;
function getClient() {
  if (!llmConfigured())
    throw new AppError("AI provider not configured: set ANTHROPIC_API_KEY in .env and restart the server.", "LLM_NOT_CONFIGURED", 503);
  return (client ??= new Anthropic()); // reads ANTHROPIC_API_KEY server-side only
}

type GenOpts<T extends z.ZodType> = { system: string; prompt: string; schema: T; effort?: "low" | "medium" | "high" };

export const geminiModel = () => process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";

type Fetch = typeof fetch;
interface GeminiBody {
  error?: { message?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] }; groundingMetadata?: { groundingChunks?: GroundingChunk[]; webSearchQueries?: string[] } }[];
  promptFeedback?: { blockReason?: string };
}

/** One Gemini generateContent request: 3 min limit, 503 retried twice, every failure mapped to an AppError. */
async function geminiCall(payload: object, fetchImpl: Fetch = fetch) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AppError("AI provider not configured: set GEMINI_API_KEY in .env and restart the server.", "LLM_NOT_CONFIGURED", 503);
  const model = geminiModel();
  const call = () =>
    fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key }, // header, never the URL
      body: JSON.stringify(payload),
      // a strategy normally takes ~1.5 min; without a limit a stalled call hangs 5 min, then fails as a bare 500
      signal: AbortSignal.timeout(180_000),
    }).catch((e: unknown) => {
      const timedOut = e instanceof Error && e.name === "TimeoutError";
      throw new AppError(
        timedOut ? "The AI provider did not answer in 3 minutes; try again" : "Could not reach the AI provider; check the connection and try again",
        timedOut ? "LLM_TIMEOUT" : "LLM_UNREACHABLE",
        504,
      );
    });
  // 503 = model overloaded, usually transient: retry twice with backoff
  let res = await call();
  for (let i = 1; res.status === 503 && i <= 2; i++) {
    await new Promise((r) => setTimeout(r, 2000 * i));
    res = await call();
  }
  const body = (await res.json().catch(() => ({}))) as GeminiBody;
  if (res.status === 429) throw new AppError("AI provider rate limit hit; retry shortly", "LLM_RATE_LIMIT", 429);
  if (res.status === 401 || res.status === 403) throw new AppError("GEMINI_API_KEY was rejected", "LLM_AUTH", 503);
  if (!res.ok) throw new AppError(`AI provider error ${res.status}: ${body.error?.message ?? res.statusText}`, "LLM_ERROR", 502);
  if (body.promptFeedback?.blockReason) throw new AppError("The AI model declined this request", "LLM_REFUSAL", 422, body.promptFeedback);
  const cand = body.candidates?.[0];
  if (cand?.finishReason === "MAX_TOKENS") throw new AppError("AI output was cut off (max tokens)", "LLM_TRUNCATED", 502);
  if (cand?.finishReason === "SAFETY") throw new AppError("The AI model declined this request", "LLM_REFUSAL", 422);
  return {
    text: cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? "",
    chunks: cand?.groundingMetadata?.groundingChunks ?? [],
    queries: cand?.groundingMetadata?.webSearchQueries ?? [],
    model,
  };
}

/** Gemini REST generateContent with a JSON schema; output re-validated with Zod. */
async function generateGemini<T extends z.ZodType>(opts: GenOpts<T>): Promise<{ data: z.infer<T>; model: string }> {
  const { $schema: _drop, ...schema } = zodToJsonSchema(opts.schema) as Record<string, unknown>;
  const r = await geminiCall({
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens: 16000 },
  });
  try {
    return { data: opts.schema.parse(JSON.parse(r.text)), model: r.model };
  } catch {
    throw new AppError("AI output did not match the expected format", "LLM_INVALID_OUTPUT", 502);
  }
}

/**
 * Gemini with Google Search grounding. Always Gemini (needs GEMINI_API_KEY), whatever LLM_PROVIDER says.
 * Returns free text (JSON mode is not combined with the search tool) plus the web sources Google actually retrieved.
 */
export async function generateGrounded(opts: { system: string; prompt: string; fetchImpl?: Fetch }) {
  return geminiCall(
    {
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { maxOutputTokens: 16000 },
    },
    opts.fetchImpl,
  );
}
export const groundingConfigured = () => !!process.env.GEMINI_API_KEY;

/** One structured-output call. Returns schema-validated data or throws an AppError. */
export async function generateStructured<T extends z.ZodType>(opts: GenOpts<T>): Promise<{ data: z.infer<T>; model: string }> {
  if (llmProvider() === "gemini") return generateGemini(opts);
  const model = llmModel();
  try {
    const res = await getClient().beta.messages.parse({
      model,
      max_tokens: 16000,
      ...(FALLBACK_MODELS.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
      output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    });
    if (res.stop_reason === "refusal") throw new AppError("The AI model declined this request", "LLM_REFUSAL", 422, res.stop_details);
    if (res.stop_reason === "max_tokens") throw new AppError("AI output was cut off (max_tokens)", "LLM_TRUNCATED", 502);
    if (!res.parsed_output) throw new AppError("AI output did not match the expected format", "LLM_INVALID_OUTPUT", 502);
    return { data: res.parsed_output as z.infer<T>, model: res.model };
  } catch (e) {
    if (e instanceof AppError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AppError("ANTHROPIC_API_KEY was rejected", "LLM_AUTH", 503);
    if (e instanceof Anthropic.RateLimitError) throw new AppError("AI provider rate limit hit; retry shortly", "LLM_RATE_LIMIT", 429);
    if (e instanceof Anthropic.APIError) throw new AppError(`AI provider error ${e.status ?? ""}: ${e.message}`, "LLM_ERROR", 502);
    throw e;
  }
}
