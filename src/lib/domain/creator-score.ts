export type CountryEvidence = "API_COUNTRY" | "LANGUAGE_INFERRED" | "SEARCH_REGION_INFERRED";

export const AUDIENCE_SCORE: Record<CountryEvidence, number> = {
  API_COUNTRY: 100, // channel country set by the creator (verified API field)
  LANGUAGE_INFERRED: 70, // channel/video language matches the market (inferred)
  SEARCH_REGION_INFERRED: 40, // only surfaced by a regionCode search (inferred)
};

export const GENRE_KEYWORDS = [
  "hip hop", "hip-hop", "hiphop", "rap", "trap", "drill", "freestyle", "cypher", "beat", "reaction",
  "music", "musik", "musique", "musica", "música", "muziek", "muzyka", "zene", "музика", "hudba", "μουσική", "מוזיקה", "müzik",
];
export const FESTIVAL_KEYWORDS = [
  "festival", "fest", "concert", "konzert", "live", "tour", "summer", "beach", "party", "rave", "travel", "vlog",
  "lifestyle", "entertainment", "trip", "sommer", "été", "estate", "verano", "lato", "nyár", "лято", "léto", "καλοκαίρι", "קיץ", "yaz",
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Distinct whole-word keyword hits ("rap" does not match "rapid"), 20 points each, capped at 100. */
export function keywordScore(texts: string[], keywords: string[]) {
  const hay = texts.join(" \n ").toLowerCase();
  const hits = keywords.filter((k) => new RegExp(`(?<!\\p{L})${escape(k)}(?!\\p{L})`, "u").test(hay));
  return { score: Math.min(100, hits.length * 20), hits };
}

/**
 * Minimum reach for a YouTube channel to be listed: enough subscribers OR enough average recent views.
 * Hidden subscriber counts (null) are judged on views alone. Change these two numbers to tune the cut.
 */
export const MIN_SUBSCRIBERS = 1_000;
export const MIN_AVG_VIEWS = 500;
export const meetsReach = (subscriberCount: number | null, avgViews: number | null) =>
  (subscriberCount ?? 0) >= MIN_SUBSCRIBERS || (avgViews ?? 0) >= MIN_AVG_VIEWS;

/** "Low confidence" YouTube channels (market only inferred from a regional search) keep this share of their score. */
export const LOW_CONFIDENCE_FACTOR = 0.8;

export interface CreatorScoreInput {
  subscriberCount: number | null;
  avgViews: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  texts: string[]; // title, description, recent video titles
  countryEvidence: CountryEvidence;
}

/**
 * Documented formula:
 *   engagementRate = (avgLikes + avgComments) / avgViews over recent videos
 *   viewsPerSub    = avgViews / subscribers
 *   engagement     = 0.6·min(100, ER/6%·100) + 0.4·min(100, viewsPerSub/25%·100)
 *                    (falls back to whichever part is available)
 *   overall        = 0.30·audience + 0.25·genre + 0.20·festival + 0.25·engagement
 *                    × 0.8 when the market is only inferred from a regional search (low confidence)
 */
export function scoreCreator(c: CreatorScoreInput) {
  const er = c.avgViews && c.avgViews > 0 && c.avgLikes !== null ? (c.avgLikes + (c.avgComments ?? 0)) / c.avgViews : null;
  const vps = c.avgViews !== null && c.subscriberCount && c.subscriberCount > 0 ? c.avgViews / c.subscriberCount : null;
  const erPart = er === null ? null : Math.min(100, (er / 0.06) * 100);
  const vpsPart = vps === null ? null : Math.min(100, (vps / 0.25) * 100);
  const engagement = erPart !== null && vpsPart !== null ? 0.6 * erPart + 0.4 * vpsPart : (erPart ?? vpsPart ?? 0);

  const audience = AUDIENCE_SCORE[c.countryEvidence];
  const genre = keywordScore(c.texts, GENRE_KEYWORDS);
  const festival = keywordScore(c.texts, FESTIVAL_KEYWORDS);
  const lowConfidence = c.countryEvidence === "SEARCH_REGION_INFERRED";
  const overall = (0.3 * audience + 0.25 * genre.score + 0.2 * festival.score + 0.25 * engagement) * (lowConfidence ? LOW_CONFIDENCE_FACTOR : 1);
  return {
    engagementRate: er,
    audienceScore: audience,
    genreScore: genre.score,
    festivalScore: festival.score,
    engagementScore: engagement,
    overallScore: overall,
    explanation: {
      formula: "overall = (0.30·audience + 0.25·genre + 0.20·festival + 0.25·engagement) × 0.8 if low confidence",
      confidencePenalty: lowConfidence ? LOW_CONFIDENCE_FACTOR : 1,
      audience: { evidence: c.countryEvidence, inferred: c.countryEvidence !== "API_COUNTRY", score: audience },
      genre: { hits: genre.hits, score: genre.score, status: "CALCULATED" },
      festival: { hits: festival.hits, score: festival.score, status: "CALCULATED" },
      engagement: { engagementRate: er, viewsPerSubscriber: vps, score: engagement, status: "CALCULATED" },
    },
  };
}

// ---------- TikTok / Instagram (AI_ESTIMATED, from web search) ----------

export type SocialConfidence = "low" | "medium" | "high";

/** Share of the score an AI-estimated creator keeps: nothing about them is measured, and low confidence must not lead the list. */
export const SOCIAL_CONFIDENCE_FACTOR: Record<SocialConfidence, number> = { high: 0.9, medium: 0.75, low: 0.5 };

export interface SocialScoreInput {
  texts: string[]; // niche, fit reason, name
  marketMatch: boolean; // web sources place the audience in this market (inferred, never verified)
  confidence: SocialConfidence;
}

/**
 * Documented formula (no engagement part: there are no measured stats):
 *   overall = (0.40·audience + 0.35·genre + 0.25·festival) × confidence factor
 *   audience = 70 when sources place the creator in the market, else 40 (both inferred)
 */
export function scoreSocialCreator(c: SocialScoreInput) {
  const audience = c.marketMatch ? AUDIENCE_SCORE.LANGUAGE_INFERRED : AUDIENCE_SCORE.SEARCH_REGION_INFERRED;
  const genre = keywordScore(c.texts, GENRE_KEYWORDS);
  const festival = keywordScore(c.texts, FESTIVAL_KEYWORDS);
  const factor = SOCIAL_CONFIDENCE_FACTOR[c.confidence];
  return {
    audienceScore: audience,
    genreScore: genre.score,
    festivalScore: festival.score,
    overallScore: (0.4 * audience + 0.35 * genre.score + 0.25 * festival.score) * factor,
    explanation: {
      formula: "overall = (0.40·audience + 0.35·genre + 0.25·festival) × confidence factor (high 0.9, medium 0.75, low 0.5)",
      confidencePenalty: factor,
      audience: { evidence: "AI_INFERRED", inferred: true, score: audience },
      genre: { hits: genre.hits, score: genre.score, status: "CALCULATED" },
      festival: { hits: festival.hits, score: festival.score, status: "CALCULATED" },
    },
  };
}
