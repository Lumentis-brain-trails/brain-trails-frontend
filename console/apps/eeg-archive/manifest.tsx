import type { AppManifest } from "@console/lib/manifest";
import { EegArchiveApp } from "./EegArchiveApp";

/**
 * The EEG archive as this build draws it (backend OPS-0007, plan V5 A1): every
 * research-consented recording of one environment, read-only, so it follows the
 * switch. The backend's manifest is version 1.0.0 too, with no widget.
 */
export const manifest: AppManifest = {
  slug: "eeg-archive",
  version: "1.0.0",
  dataApi: "ops/v1",
  followsEnv: true,
  Page: EegArchiveApp,
  widgets: {},
};
