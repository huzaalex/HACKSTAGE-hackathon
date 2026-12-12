import { route } from "@/lib/api";
import { prisma } from "@/lib/db";
import { groundingConfigured, llmConfigured, llmModel, llmProvider } from "@/lib/services/llm";

export const GET = route(async () => ({
  sources: await prisma.dataSource.findMany({ orderBy: { key: "asc" } }),
  integrations: {
    youtube: { configured: !!process.env.YOUTUBE_API_KEY },
    social: { configured: groundingConfigured() }, // TikTok/Instagram via Gemini + Google Search
    llm: { provider: llmProvider(), configured: llmConfigured(), model: llmConfigured() ? llmModel() : null },
  },
}));
