"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { actions, useStore } from "@/lib/client/store";
import type { Intel, StrategyResult } from "@/lib/client/types";
import type { Market } from "@/lib/client/markets";
import { fmtDateTime, fmtEur, fmtInt, fmtPct } from "@/lib/client/format";
import { SourceTag } from "@/components/common/SourceTag";
import { Button } from "@/components/common/Button";
import { Segmented } from "@/components/common/Field";
import { EmptyState, Notice } from "@/components/common/States";
import { Block } from "./parts";

export function StrategyTab({ intel, market }: { intel: Intel; market: Market }) {
  const code = market.code;
  const generated = useStore((s) => s.strategy[code]);
  const llm = useStore((s) => s.sources.data?.integrations.llm);
  const [lang, setLang] = useState<"en" | "ro">("en");
  const doc: StrategyResult | null = generated?.data ?? intel.latestStrategy ?? null;
  const creatorName = new Map(intel.creators.map((c) => [c.id, c.name]));

  return (
    <div className="flex flex-col gap-8">
      <div className="relative overflow-hidden rounded-[4px] border border-line-2 bg-surface-2 p-5 sm:p-6">
        <p className="label">AI strategist · {market.name}</p>
        <p className="mt-3 max-w-[56ch] text-[14px] leading-relaxed text-ink-2">
          A country plan written by the AI model on top of calculated inputs: rank, the recommended budget and three budget scenarios, the market&apos;s
          creators and artists. The model may not invent numbers or names; anything it references that is not in the data is removed.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="lg"
            loading={generated?.loading}
            disabled={!llm?.configured}
            onClick={() => void actions.generateStrategy(code, lang)}
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            {doc ? "Regenerate country strategy" : "Generate country strategy"}
          </Button>
          <Segmented
            label="Explanation language"
            value={lang}
            onChange={setLang}
            options={[
              { value: "en", label: "Explain in EN" },
              { value: "ro", label: "Explain in RO" },
            ]}
          />
        </div>
        {generated?.loading && <p className="mt-3 text-[12.5px] text-ink-3">Writing the {market.name} plan. This usually takes 20–60 seconds.</p>}
        {generated?.error && (
          <p className="mt-3 text-[12.5px] text-red" role="alert">
            {generated.error.message}
          </p>
        )}
        {llm && !llm.configured && (
          <p className="mt-3 text-[12.5px] text-ink-3">
            Not configured: add <code className="font-mono text-ink-2">{llm.provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"}</code> to{" "}
            <code className="font-mono text-ink-2">.env</code> (provider: {llm.provider}) and restart the server.
          </p>
        )}
      </div>

      {!doc && !generated?.loading && (
        <EmptyState
          title="No strategy generated for this market yet"
          body="Generate one to get the campaign concept, localized slogans, social copy, TikTok and Instagram concepts, recommended creators and artists, budget scenarios, risks and next actions."
        />
      )}

      {doc && <StrategyDoc doc={doc} creatorName={creatorName} />}
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-ink">
          <span className="label mt-1 w-5 shrink-0 text-acid">{String(i + 1).padStart(2, "0")}</span>
          {t}
        </li>
      ))}
    </ul>
  );
}

function StrategyDoc({ doc, creatorName }: { doc: StrategyResult; creatorName: Map<string, string> }) {
  const { ai, calculated } = doc;
  const tiktok = ai.contentConcepts.filter((c) => c.platform === "tiktok");
  const instagram = ai.contentConcepts.filter((c) => c.platform === "instagram");
  return (
    <article className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <SourceTag status="AI_ESTIMATED" />
        <span className="label">{ai.model}</span>
        <span className="label">{fmtDateTime(doc.createdAt)}</span>
        <span className="label">
          Data: creators {doc.dataStatuses.creators.join("/") || "none"} · artists {doc.dataStatuses.artists.join("/") || "none"} · scores{" "}
          {doc.dataStatuses.strategicScores}
        </span>
      </div>

      <Block title="Campaign concept" tag={<SourceTag status="AI_ESTIMATED" />}>
        <p className="display text-[30px] leading-[0.95] text-ink sm:text-[36px]">{ai.campaignAngle}</p>
        <p className="mt-4 text-[14px] leading-relaxed text-ink-2">{ai.opportunityOverview}</p>
      </Block>

      <Block title="Localized slogans" tag={<SourceTag status="AI_ESTIMATED" />}>
        <ul className="grid gap-px overflow-hidden rounded-[3px] border border-line bg-line sm:grid-cols-2">
          {ai.slogans.map((s, i) => (
            <li key={i} className="bg-surface-2 p-4">
              <p className="text-[17px] font-semibold leading-snug text-ink">“{s.text}”</p>
              <p className="label mt-2">{s.language}</p>
              <p className="mt-1.5 text-[12.5px] leading-snug text-ink-3">{s.explanation}</p>
            </li>
          ))}
        </ul>
      </Block>

      <Block title="Social copy" tag={<SourceTag status="AI_ESTIMATED" />}>
        <ul className="flex flex-col gap-3">
          {ai.socialCopy.map((s, i) => (
            <li key={i} className="rounded-[3px] border border-line bg-surface-2 p-4">
              <p className="label">
                {s.platform} · {s.language}
              </p>
              <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-ink">{s.text}</p>
              <p className="mt-2 text-[12px] text-ink-3">{s.explanation}</p>
            </li>
          ))}
        </ul>
      </Block>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[
          { title: "TikTok concepts", items: tiktok },
          { title: "Instagram concepts", items: instagram },
        ].map((g) => (
          <Block key={g.title} title={g.title} tag={<SourceTag status="AI_ESTIMATED" />}>
            {g.items.length ? (
              <ul className="flex flex-col gap-3">
                {g.items.map((c, i) => (
                  <li key={i} className="border-l-2 border-acid/60 pl-3">
                    <p className="text-[14px] font-semibold text-ink">{c.title}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{c.concept}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-ink-3">None proposed.</p>
            )}
          </Block>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Block title="Recommended creators" tag={<SourceTag status="AI_ESTIMATED" />}>
          {ai.recommendedCreators.length ? (
            <ul className="flex flex-col gap-3">
              {ai.recommendedCreators.map((r) => (
                <li key={r.creatorId}>
                  <p className="text-[14px] font-semibold text-ink">{creatorName.get(r.creatorId) ?? r.creatorId}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{r.why}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-ink-3">None.</p>
          )}
        </Block>
        <Block title="Recommended artists" tag={<SourceTag status="AI_ESTIMATED" />}>
          <ul className="flex flex-col gap-3">
            {[...ai.localArtists.map((a) => ({ ...a, kind: "Local" })), ...ai.emergingArtists.map((a) => ({ ...a, kind: "Emerging" }))].map((a, i) => (
              <li key={i}>
                <p className="text-[14px] font-semibold text-ink">
                  {a.name} <span className="label ml-1">{a.kind}</span>
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{a.why}</p>
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <Block title="Budget and scenarios" tag={<SourceTag status="CALCULATED" label="Numbers calculated" />}>
        <p className="text-[14px] leading-relaxed text-ink-2">
          Suggested <strong className="font-semibold text-ink">{fmtEur(calculated.budget.suggestedWeeklyBudget)}</strong> per week (
          {fmtPct(calculated.budget.suggestedShare)} of week {calculated.budget.nextWeek}&apos;s {fmtEur(calculated.budget.weekBudget)}),{" "}
          {calculated.budget.remainingWeeks} weeks remaining.
        </p>
        <div className="relative mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line-2">
                {["Scenario", "Weekly budget", "Acquisitions / wk", "Tourists / wk", "Revenue / wk", "Tourists, remaining weeks"].map((h) => (
                  <th key={h} scope="col" className="label py-2 pr-4 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {calculated.scenarios.map((s) => (
                <tr key={s.name} className="border-b border-line">
                  <th scope="row" className="py-2.5 pr-4 font-semibold capitalize text-ink">
                    {s.name}
                  </th>
                  <td className="num py-2.5 pr-4 text-ink">{fmtEur(s.weeklyBudget)}</td>
                  <td className="num py-2.5 pr-4 text-ink-2">{fmtInt(s.acquisitions)}</td>
                  <td className="num py-2.5 pr-4 text-ink-2">{fmtInt(s.tourists)}</td>
                  <td className="num py-2.5 pr-4 text-ink-2">{fmtEur(s.revenue)}</td>
                  <td className="num py-2.5 pr-4 text-ink">{fmtInt(s.overRemainingWeeks.tourists)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-start gap-2">
          <SourceTag status="AI_ESTIMATED" />
          <p className="text-[13.5px] leading-relaxed text-ink-2">{ai.budgetCommentary}</p>
        </div>
      </Block>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Block title="Risks" tag={<SourceTag status="AI_ESTIMATED" />}>
          <List items={ai.risks} />
        </Block>
        <Block title="Next actions" tag={<SourceTag status="AI_ESTIMATED" />}>
          <List items={ai.nextActions} />
        </Block>
      </div>

      {(ai.dataCaveats.length > 0 || doc.removedUnsupportedReferences.length > 0) && (
        <Notice tone="warn">
          <span>
            <strong className="font-semibold text-ink">Data caveats.</strong> {ai.dataCaveats.join(" ")}
            {doc.removedUnsupportedReferences.length > 0 && ` Removed references not found in the data: ${doc.removedUnsupportedReferences.join(", ")}.`}
          </span>
        </Notice>
      )}
    </article>
  );
}
