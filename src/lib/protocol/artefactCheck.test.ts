import { describe, expect, test, vi } from "vitest";
import {
  ARTEFACT_ACTIONS,
  artefactFilename,
  artefactRowsFromMarkers,
  buildArtefactRow,
  downloadTextFile,
  formatArtefactCsv,
  formatArtefactJson,
} from "./artefactCheck";
import type { Marker } from "./marker";

describe("artefactCheck", () => {
  test("lists all eight requested calibration actions in checklist order", () => {
    expect(ARTEFACT_ACTIONS.map((a) => [a.code, a.id, a.mode])).toEqual([
      ["a", "eyes_closed", "span"],
      ["b", "eyes_open", "span"],
      ["c", "blink", "countdown"],
      ["D", "eye_movement_lr", "countdown"],
      ["d", "jaw_clench", "countdown"],
      ["e", "nod_head", "countdown"],
      ["f", "turn_head", "countdown"],
      ["g", "adjust_headband", "countdown"],
    ]);
  });

  test("prefers fitted EEG session milliseconds when available and falls back to run clock", () => {
    const eegMarker: Marker = {
      label: "artefact_mark",
      kind: "stimulus",
      tSessionS: 12.3456,
      tRunMs: 12350.1,
      tMonotonicMs: 50000,
      seq: 3,
      meta: { action: "blink" },
    };
    const eegRow = buildArtefactRow({
      index: 1,
      action: "blink",
      event: "mark",
      hostMs: 50000,
      mountedHostMs: 37650,
      marker: eegMarker,
      wallClockIso: "2026-12-19T05:00:12.345Z",
    });
    expect(eegRow).toEqual({
      index: 1,
      action: "blink",
      event: "mark",
      t_ms: 12345.6,
      t_eeg_ms: 12345.6,
      t_run_ms: 12350.1,
      clock: "eeg",
      duration_ms: null,
      early: false,
      span_id: null,
      live_flags: [],
      wall_clock_iso: "2026-12-19T05:00:12.345Z",
    });

    const runOnly = buildArtefactRow({
      index: 2,
      action: "jaw_clench",
      event: "mark",
      hostMs: 40650.25,
      mountedHostMs: 37650,
      wallClockIso: "2026-12-19T05:00:03.000Z",
    });
    expect(runOnly.clock).toBe("run");
    expect(runOnly.t_eeg_ms).toBeNull();
    expect(runOnly.t_ms).toBe(3000.25);
    expect(runOnly.t_run_ms).toBe(3000.25);
  });

  test("reconstructs rows from markers and exports clean CSV and JSON", () => {
    const markers: Marker[] = [
      {
        label: "block_start",
        kind: "stage",
        tSessionS: 0.5,
        tRunMs: 500,
        tMonotonicMs: 1500,
        meta: {},
      },
      {
        label: "artefact_span_start",
        kind: "stimulus",
        tSessionS: 1.25,
        tRunMs: 1250,
        tMonotonicMs: 2250,
        meta: {
          action: "eyes_closed",
          span_id: 1,
          wall_clock_iso: "2026-12-19T05:00:01.250Z",
        },
      },
      {
        label: "artefact_span_end",
        kind: "stimulus",
        tSessionS: 61.25,
        tRunMs: 61250,
        tMonotonicMs: 62250,
        meta: {
          action: "eyes_closed",
          span_id: 1,
          duration_ms: 60000,
          early: false,
          wall_clock_iso: "2026-12-19T05:01:01.250Z",
        },
      },
      {
        label: "artefact_mark",
        kind: "stimulus",
        tSessionS: 65.5,
        tRunMs: 65500,
        tMonotonicMs: 66500,
        meta: {
          action: "adjust_headband",
          wall_clock_iso: "2026-12-19T05:01:05.500Z",
        },
      },
    ];

    const rows = artefactRowsFromMarkers(markers);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => [r.action, r.event, r.t_ms, r.duration_ms])).toEqual(
      [
        ["eyes_closed", "start", 1250, null],
        ["eyes_closed", "stop", 61250, 60000],
        ["adjust_headband", "mark", 65500, null],
      ]
    );

    const csv = formatArtefactCsv(rows);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe(
      "index,action,event,t_ms,t_eeg_ms,t_run_ms,clock,duration_ms,early,span_id,live_flags,wall_clock_iso"
    );
    expect(lines[1]).toBe(
      "1,eyes_closed,start,1250.00,1250.00,1250.00,eeg,,false,1,,2026-12-19T05:00:01.250Z"
    );
    expect(lines[2]).toBe(
      "2,eyes_closed,stop,61250.00,61250.00,61250.00,eeg,60000.00,false,1,,2026-12-19T05:01:01.250Z"
    );
    expect(lines[3]).toBe(
      "3,adjust_headband,mark,65500.00,65500.00,65500.00,eeg,,false,,,2026-12-19T05:01:05.500Z"
    );

    const parsed = JSON.parse(
      formatArtefactJson(rows, {
        sessionId: "sess-12345678",
        recordingId: "r1",
      })
    );
    expect(parsed.schema).toBe("brain-trails.artefact-sequence.v1");
    expect(parsed.unit).toBe("ms");
    expect(parsed.count).toBe(3);
    expect(parsed.session_id).toBe("sess-12345678");
    expect(parsed.recording_id).toBe("r1");
    expect(parsed.events).toHaveLength(3);
    expect(artefactFilename("csv", "sess-12345678")).toMatch(
      /^artefact-sequence-sess-123-.*\.csv$/
    );
  });

  test("downloadTextFile creates and clicks a temporary anchor", () => {
    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:test");
    const revokeUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    downloadTextFile("seq.csv", "a,b\n1,2\n", "text/csv");
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);

    createUrl.mockRestore();
    revokeUrl.mockRestore();
    click.mockRestore();
  });
});
