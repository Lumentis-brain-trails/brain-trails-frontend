import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { IntlEn, IntlIt } from "@console/i18n/testing";
import { ByTier } from "./ByTier";
import type { EngagementPayload } from "./lib/stats";

const base: EngagementPayload = {
  weeks: 4,
  cohort: null,
  per_week: [],
  per_month: [],
  sessions_per_person: [],
  retention: [],
  days_since_last: [],
};

const payload: EngagementPayload = {
  ...base,
  by_tier: [
    { tier: "all", people: 24, sessions_per_week: 1.25, weeks_active: 2.5 },
    { tier: "pro", people: 14, sessions_per_week: 2, weeks_active: 3 },
    { tier: "free", people: null, sessions_per_week: null, weeks_active: null },
  ],
  retained_days: [
    {
      tier: "all",
      people: 20,
      after: [
        { days: 7, people: 18, share: 0.5 },
        { days: 30, people: 0, share: null },
        { days: 60, people: 0, share: null },
      ],
    },
    { tier: "free", people: null, after: null },
  ],
  messages: [
    {
      tier: "all",
      channel: "email",
      people: 30,
      messages: 80,
      followed: 0.25,
      clicked: 0.1,
    },
    {
      tier: "pro",
      channel: "push",
      people: 12,
      messages: 40,
      followed: 0.4,
      clicked: 0,
    },
  ],
};

function rowOf(text: string, table: number): HTMLElement {
  const rows = within(screen.getAllByRole("table")[table]).getAllByRole("row");
  const row = rows.find((r) => r.textContent?.startsWith(text));
  if (!row) throw new Error(`no row ${text}`);
  return row;
}

const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((c) => c.textContent);

afterEach(cleanup);

test("tiers, day-N retention and messages, with hidden groups as dashes", () => {
  render(
    <IntlEn>
      <ByTier payload={payload} retentionDays={[7, 30, 60]} />
    </IntlEn>
  );
  expect(cells(rowOf("Everyone", 0))).toEqual(["Everyone", "24", "1.3", "2.5"]);
  expect(cells(rowOf("Free", 0))).toEqual(["Free", "–", "–", "–"]);
  expect(screen.getByText("Day 30")).toBeTruthy();
  expect(cells(rowOf("Everyone", 1))).toEqual([
    "Everyone",
    "20",
    "50%",
    "–",
    "–",
  ]);
  expect(cells(rowOf("Free", 1))).toEqual(["Free", "–", "–", "–", "–"]);
  expect(cells(rowOf("Everyone", 2))).toEqual([
    "Everyone",
    "Email",
    "30",
    "80",
    "25%",
    "10%",
  ]);
  expect(cells(rowOf("Pro", 2))).toEqual([
    "Pro",
    "Push",
    "12",
    "40",
    "40%",
    "0%",
  ]);
});

test("empty groups say so, in Italian too", () => {
  render(
    <IntlIt>
      <ByTier
        payload={{ ...base, by_tier: [], retained_days: [], messages: [] }}
        retentionDays={[7, 30, 60]}
      />
    </IntlIt>
  );
  expect(
    screen.getByText("Nessun messaggio è partito in questo periodo.")
  ).toBeTruthy();
  expect(screen.queryAllByRole("table")).toEqual([]);
});

test("a snapshot from before the tiers asks for a refresh", () => {
  render(
    <IntlEn>
      <ByTier payload={base} retentionDays={[7, 30, 60]} />
    </IntlEn>
  );
  expect(
    screen.getByText(
      "This snapshot was taken before the tiers were counted: refresh it."
    )
  ).toBeTruthy();
});
