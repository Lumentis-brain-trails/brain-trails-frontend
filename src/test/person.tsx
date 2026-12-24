/**
 * The API as the person who trains sees it, for the tests of their screens: one function
 * that answers each `GET`, and a render with the providers those screens need.
 */
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import en from "../../messages/en.json";
import it from "../../messages/it.json";
import { ApiRequestError } from "@/lib/api";

export const refusal = (status: number, code: string) =>
  new ApiRequestError(status, { code, message: code });

const game = (slug: string, title: string, titleIt: string) => ({
  slug,
  version: "0.4.0",
  title: { en: title, it: titleIt },
  summary: { en: "" },
  paradigm: "x",
  domains: ["x"],
  eeg_ready: true,
  sensory: {},
  base_url: `https://ex.test/${slug}/0.4.0/`,
  entry: "index.html",
});

export const CARDS = [
  game("attraversamento", "The crossing", "L'attraversamento"),
  game("rotonda-amici", "The roundabout", "La rotonda"),
  game("banco-del-mercato", "The market stall", "Il banco del mercato"),
  game("cucina", "The kitchen", "La cucina"),
  game("pranzo", "Lunch", "Il pranzo"),
  game("montaggio", "Assembly", "Il montaggio"),
];

export const PROGRAM = {
  enrolment_id: "e1",
  program: "path",
  program_title: { en: "The path" },
  program_version: 1,
  source: "carer",
  starts_on: "2026-12-01",
  stage: "core",
  stopped: false,
  week: 2,
  weeks_total: 8,
  rhythm: { due: 3, done: 1, days: [] },
  targets: { per_week: null, minutes: null },
  week_complete: false,
  weeks_trained: 1,
  sessions_done: 4,
  adherence: 1,
  last_session_on: null,
  next_booster_week: null,
  path: [],
  organisation: "Studio Uno",
  trained_today: false,
  headband: "tier_required" as string | null,
  today: {
    index: 0,
    minutes: 9,
    slots: ["attraversamento", "cucina"].map((exercise, i) => ({
      exercise,
      role: "core",
      minutes: 4 + i,
      available: true,
      version: "0.4.0",
      title: CARDS.find((c) => c.slug === exercise)!.title,
      level: 2,
      level_source: "staircase",
    })),
  },
  messages: [] as unknown[],
};

export const CLINIC = {
  organisation: "Studio Uno",
  carers: ["Anna Riva", null],
  sees: ["games", "eeg", "context", "progress", "messages"],
  sees_version: "v2",
  accepted_at: "2026-12-01T10:00:00Z",
  needs_acceptance: false,
  headband_stopped_at: null as string | null,
  share_results: "nothing",
};

export interface World {
  features: Record<string, boolean>;
  tier: "free" | "pro" | "premium";
  trial: boolean;
  me: Record<string, unknown>;
  /** Each path's own answer; an Error is thrown. */
  answers: Record<string, unknown>;
}

export const TRAINING = {
  exercises: true,
  entitlements: true,
  programs: true,
  workspaces_multi: true,
};

export function newWorld(): World {
  return {
    features: { ...TRAINING },
    tier: "free",
    trial: true,
    me: { email: "ada@example.com", role: "user", shell: "app" },
    answers: {},
  };
}

/** Somebody's patient, with a program and a clinic. */
export function patientWorld(): World {
  const world = newWorld();
  world.me = { ...world.me, shell: "client", is_client: true };
  world.answers["me/program"] = PROGRAM;
  world.answers["me/clinic"] = CLINIC;
  return world;
}

const STORY_SESSIONS = "sessions?mine=true&limit=100&workspace=p";

/**
 * Somebody with Pro who follows the story, `pages` pages into it: a session every other
 * day, the last one `daysAgo` days before `now` (none on the same day unless 0).
 */
export function storyWorld(pages: number, now: Date, daysAgo = 2): World {
  const world = newWorld();
  world.tier = "pro";
  world.me = { ...world.me, id: "u1", companion: "frank" };
  world.answers["me/program"] = { ...PROGRAM, organisation: null };
  world.answers[STORY_SESSIONS] = Array.from({ length: pages }, (_, i) => {
    const at = new Date(+now - (daysAgo + 2 * i) * 86_400_000).toISOString();
    return {
      id: `s${i}`,
      status: "done",
      title: "Program session",
      started_at: at,
      ended_at: at,
      block_scores: [{ exercise: "cucina@0.4.0" }],
    };
  });
  return world;
}

/** `api.page` in `world`: the whole list on one page. */
export async function answerPage(world: World, path: string) {
  return { items: (await answer(world, path)) as unknown[], next: null };
}

/** What `GET path` answers in `world`. */
export async function answer(world: World, path: string): Promise<unknown> {
  if (path in world.answers) {
    const given = world.answers[path];
    if (given instanceof Error) throw given;
    return given;
  }
  switch (path) {
    case "config":
      return { features: world.features };
    case "auth/me":
      return world.me;
    case "me/entitlements":
      return {
        enabled: true,
        tier: world.tier,
        grants: [],
        trial_available: world.trial,
      };
    case "me/program":
      throw world.tier === "free"
        ? refusal(403, "tier_required")
        : refusal(404, "no_program");
    case "exercises":
      return CARDS;
    case "me/clinic":
    case "me/messages":
      throw refusal(404, "no_clinic");
    // a backend from before the person's statistics, unless a test gives them
    case "me/statistics?window=month":
      throw world.tier === "free"
        ? refusal(403, "tier_required")
        : refusal(404, "not_found");
    case "workspaces":
      return [
        {
          id: "p",
          kind: "personal",
          name: "Personal",
          status: "active",
          relations: ["owner"],
        },
      ];
    default:
      return [];
  }
}

export function renderApp(node: React.ReactNode, locale: "en" | "it" = "en") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "en" ? en : it}
    >
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </NextIntlClientProvider>
  );
}
