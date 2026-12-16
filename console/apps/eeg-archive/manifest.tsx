import type { AppManifest } from "@console/lib/manifest";
import { EegArchiveApp } from "./EegArchiveApp";

/**
 * The EEG archive as this build draws it (backend OPS-0007, plan V5 A1): every
 * research-consented recording of one environment, read-only, so it follows the
 * switch. 1.1.0 adds fact sheets on a recording and a person, and the list's CSV
 * (backend OPS-0008, plan V5 A3). The backend's manifest is version 1.1.0 too, with no
 * widget.
 */
export const manifest: AppManifest = {
  slug: "eeg-archive",
  version: "1.1.0",
  dataApi: "ops/v1",
  followsEnv: true,
  Page: EegArchiveApp,
  widgets: {},
};
