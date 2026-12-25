import { describe, expect, test } from "vitest";
import { APPS, appFor } from "./apps";

/**
 * The frontend's native apps match the backend's manifests (console/apps/<slug>/
 * manifest.py): the same slugs, versions and exported widgets. A change on one side
 * without the other fails here.
 */
const BACKEND = {
  "beta-testers": { version: "1.0.0", widgets: ["pending_applications"] },
  documents: { version: "1.0.0", widgets: ["drafts"] },
  "eeg-archive": { version: "1.1.0", widgets: [] },
  health: { version: "0.1.0", widgets: ["failed_jobs", "restarts_24h"] },
  moderation: { version: "1.0.0", widgets: ["review_queue"] },
  overview: { version: "1.1.0", widgets: ["recordings_14d"] },
  "pipeline-lab": { version: "1.0.0", widgets: [] },
  roadmap: { version: "1.1.0", widgets: ["next_milestone"] },
  statistics: {
    version: "1.1.0",
    widgets: ["active_week", "sessions_week", "signups_14d"],
  },
  worklog: { version: "1.1.0", widgets: ["tokens_week", "work_week"] },
};

// Health is at 0.2.0 since its alarms (plan V6, 9.2). Said here and not on its row: the
// open archive pull requests add a row right above it, and two edits on neighbouring
// lines leave the later pull request out of dev. Fold it into the row once they are in.
BACKEND.health.version = "0.2.0";

/** The apps whose header carries the environment switch (OPS-0005): product data. */
const FOLLOWS_ENV = [
  "beta-testers",
  "eeg-archive",
  "health",
  "moderation",
  "overview",
  "pipeline-lab",
  "statistics",
];

describe("the app registry", () => {
  test("the frontend draws exactly the backend's apps, at the same versions", () => {
    expect(Object.keys(APPS).sort()).toEqual(Object.keys(BACKEND));
    for (const [slug, expected] of Object.entries(BACKEND)) {
      const manifest = appFor(slug)!;
      expect(manifest.version).toBe(expected.version);
      expect(manifest.dataApi).toBe("ops/v1");
      expect(Object.keys(manifest.widgets).sort()).toEqual(expected.widgets);
    }
    expect(appFor("nothing")).toBeUndefined();
  });

  test("the apps that read product data, and only those, follow the switch", () => {
    expect(
      Object.values(APPS)
        .filter((m) => m.followsEnv)
        .map((m) => m.slug)
        .sort()
    ).toEqual(FOLLOWS_ENV);
  });
});
