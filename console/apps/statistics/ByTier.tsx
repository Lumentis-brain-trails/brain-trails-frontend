"use client";

import { useTranslations } from "next-intl";
import { Block } from "./Block";
import {
  type EngagementPayload,
  count,
  decimal,
  retainedAt,
  share,
} from "./lib/stats";

/** A tier's name as the page writes it: `all`, a tier, or `unknown`. */
function useTierLabel() {
  const t = useTranslations("console.statistics.tiers");
  return (tier: string) =>
    ["all", "free", "pro", "premium", "unknown"].includes(tier)
      ? t(tier as never)
      : tier;
}

/** A header cell of the tier tables, right-aligned like the numbers under it. */
function Th({ children }: { children?: React.ReactNode }) {
  return <th className="pb-2 text-right font-medium">{children}</th>;
}

/** A number cell of the tier tables. */
function Td({ children }: { children: React.ReactNode }) {
  return <td className="py-1.5 text-right tabular-nums">{children}</td>;
}

/**
 * The engagement report's part by tier and channel (plan V5, E5): sessions per person
 * per week and weeks active by tier, retention at the days the definitions name, and
 * the share of Frank's messages followed by a session. Every row's tier is the one on
 * the act's usage event, never the person's today. A snapshot taken before Statistics
 * 1.1.0 carries none of it and the page asks for a refresh instead.
 */
export function ByTier({
  payload,
  retentionDays,
}: {
  payload: EngagementPayload;
  retentionDays: number[];
}) {
  const t = useTranslations("console.statistics.byTier");
  const tChannels = useTranslations("console.statistics.channels");
  const tier = useTierLabel();
  const { by_tier, retained_days, messages } = payload;
  if (!by_tier || !retained_days || !messages) {
    return (
      <Block title={t("title")}>
        <p className="text-[13px] text-ink-3">{t("refresh")}</p>
      </Block>
    );
  }
  return (
    <>
      <Block title={t("title")}>
        {by_tier.length === 0 ? (
          <p className="text-[13px] text-ink-3">{t("noSessions")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-[12px] text-ink-3">
                <tr>
                  <th className="pb-2 font-medium">{t("tier")}</th>
                  <Th>{t("people")}</Th>
                  <Th>{t("sessionsPerWeek")}</Th>
                  <Th>{t("weeksActive")}</Th>
                </tr>
              </thead>
              <tbody>
                {by_tier.map((r) => (
                  <tr key={r.tier} className="border-t border-hairline">
                    <td className="py-1.5 pr-3">{tier(r.tier)}</td>
                    <Td>{count(r.people)}</Td>
                    <Td>{decimal(r.sessions_per_week)}</Td>
                    <Td>{decimal(r.weeks_active)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>
      <Block title={t("retention")}>
        {retained_days.length === 0 ? (
          <p className="text-[13px] text-ink-3">{t("noFirst")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-[12px] text-ink-3">
                <tr>
                  <th className="pb-2 font-medium">{t("tier")}</th>
                  <Th>{t("firstSessions")}</Th>
                  {retentionDays.map((d) => (
                    <Th key={d}>{t("dayN", { n: d })}</Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {retained_days.map((r) => (
                  <tr key={r.tier} className="border-t border-hairline">
                    <td className="py-1.5 pr-3">{tier(r.tier)}</td>
                    <Td>{count(r.people)}</Td>
                    {retentionDays.map((d) => (
                      <Td key={d}>{retainedAt(r, d)}</Td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>
      <Block title={t("messages")}>
        {messages.length === 0 ? (
          <p className="text-[13px] text-ink-3">{t("noMessages")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-[12px] text-ink-3">
                <tr>
                  <th className="pb-2 font-medium">{t("tier")}</th>
                  <th className="pb-2 font-medium">{t("channel")}</th>
                  <Th>{t("people")}</Th>
                  <Th>{t("sent")}</Th>
                  <Th>{t("followed")}</Th>
                  <Th>{t("clicked")}</Th>
                </tr>
              </thead>
              <tbody>
                {messages.map((r) => (
                  <tr
                    key={`${r.tier}-${r.channel}`}
                    className="border-t border-hairline"
                  >
                    <td className="py-1.5 pr-3">{tier(r.tier)}</td>
                    <td className="py-1.5 pr-3">
                      {r.channel === "email" || r.channel === "push"
                        ? tChannels(r.channel)
                        : r.channel}
                    </td>
                    <Td>{count(r.people)}</Td>
                    <Td>{count(r.messages)}</Td>
                    <Td>{share(r.followed)}</Td>
                    <Td>{share(r.clicked)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>
    </>
  );
}
