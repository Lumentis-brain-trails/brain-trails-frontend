"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ErrorBanner, KeyValue } from "@/components/ui";
import { useOps } from "@console/components/env";
import { useErrorText } from "@console/components/useErrorText";
import type {
  LabPin,
  LabProbe,
  LabProbeResult,
  LabRun,
} from "@console/lib/client";
import { colourOfId, stopText } from "../lib/graph";
import { metric } from "../lib/lab";
import { CoverView, FieldView } from "./GraphResult";
import { Section, Summary } from "./RunView";

/**
 * A done probe: a slider over its stops, each read without another request (bt-ops
 * computed them all). The stop shows the cover's shape, the output values per label,
 * the A-minus-B difference per person, the traced windows on the cover, and "Use this
 * value", which reruns the parent with it and records whether it was chosen by looking
 * at the separation.
 */
export function ProbeResult({
  result,
  config,
  onOpen,
}: {
  result: LabProbeResult;
  config: LabProbe;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations("console.pipelineLab.probe");
  const errorText = useErrorText();
  const ops = useOps();
  const queryClient = useQueryClient();
  const stops = result.stops;
  const [at, setAt] = useState(() => {
    const one = stops.findIndex((s) => s.value === 1);
    return one >= 0 ? one : Math.floor(stops.length / 2);
  });
  const [tuned, setTuned] = useState(false);
  const stop = stops[Math.min(at, stops.length - 1)];
  const pin = useMutation({
    mutationFn: () =>
      ops.post<LabRun>(`lab/runs/${result.parent}/pin`, {
        step: result.step,
        param: config.param,
        value: stop.value,
        probe: null,
        tuned_on_outcome: tuned,
      } satisfies LabPin),
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ["lab-runs"] });
      onOpen(run.id);
    },
  });
  if (!stop) return <p className="text-[14px] text-ink-3">{t("noStops")}</p>;
  const marks = new Map<number, string[]>();
  for (const [id, view] of Object.entries(stop.samples ?? {})) {
    if (
      stop.graph &&
      view.group === stop.graph.group &&
      typeof view.ball === "number"
    )
      marks.set(view.ball, [...(marks.get(view.ball) ?? []), colourOfId(id)]);
  }
  const labels = result.summary.labels.map((l) => l.label);
  const measureLabels = [
    ...new Set(
      Object.values(stop.measures ?? {}).flatMap((m) => Object.keys(m))
    ),
  ];
  return (
    <div className="grid gap-4">
      {!result.same_data && <ErrorBanner message={t("otherData")} />}
      <Section title={t("slider", { step: result.step, param: result.param })}>
        <input
          type="range"
          min={0}
          max={stops.length - 1}
          step={1}
          value={at}
          aria-label={t("sliderLabel", { param: result.param })}
          aria-valuetext={stopText(stop.value)}
          onChange={(e) => setAt(e.target.valueAsNumber)}
          className="w-full"
        />
        <div className="flex justify-between font-mono text-[12px] text-ink-3">
          {stops.map((s, i) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setAt(i)}
              className={i === at ? "font-semibold text-ink-1" : undefined}
            >
              {stopText(s.value)}
            </button>
          ))}
        </div>
        {stop.error ? (
          <ErrorBanner message={t("refused", { code: stop.error })} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="grid content-start gap-1">
              {Object.entries(stop.shape ?? {}).map(([key, value]) => (
                <KeyValue key={key} label={key} value={metric(value)} mono />
              ))}
            </div>
            {stop.field && <FieldView field={stop.field} />}
            {stop.graph && (
              <div className="grid gap-2">
                <CoverView graph={stop.graph} labels={labels} marks={marks} />
                <div className="flex flex-wrap gap-2">
                  {Object.entries(stop.samples ?? {}).map(([id, view]) => (
                    <span
                      key={id}
                      className="flex items-center gap-1.5 font-mono text-[12px]"
                    >
                      <span
                        aria-hidden
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ background: colourOfId(id) }}
                      />
                      {id}
                      {typeof view.ball === "number" &&
                        ` · ${t("ball", { ball: view.ball })}`}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Section>
      {!stop.error && Object.keys(stop.measures ?? {}).length > 0 && (
        <Section title={t("measures")}>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-ink-3">
                  <th className="py-1 pr-3 font-medium">{t("value")}</th>
                  {measureLabels.map((l) => (
                    <th key={l} className="py-1 pr-3 font-medium">
                      {l || "–"}
                    </th>
                  ))}
                  {Object.keys(stop.differences ?? {}).length > 0 && (
                    <>
                      <th className="py-1 pr-3 font-medium">
                        {t("difference")}
                      </th>
                      <th className="py-1 pr-3 font-medium">{t("positive")}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {Object.entries(stop.measures ?? {}).map(([name, byLabel]) => {
                  const d = stop.differences?.[name];
                  return (
                    <tr key={name} className="border-t border-hairline">
                      <td className="py-1 pr-3 font-mono">{name}</td>
                      {measureLabels.map((l) => (
                        <td key={l} className="py-1 pr-3 tabular-nums">
                          {metric(byLabel[l])}
                        </td>
                      ))}
                      {d && (
                        <>
                          <td className="py-1 pr-3 tabular-nums">
                            {metric(d.mean)}
                          </td>
                          <td className="py-1 pr-3 tabular-nums">
                            {metric(d.share_positive)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      <Section title={t("pinTitle")}>
        <p className="text-[14px] text-ink-2">
          {t("pinText", { value: stopText(stop.value), param: result.param })}
        </p>
        <label className="flex items-center gap-2 text-[14px]">
          <input
            type="checkbox"
            checked={tuned}
            onChange={(e) => setTuned(e.target.checked)}
          />
          {t("tuned")}
        </label>
        <div>
          <Button
            size="sm"
            disabled={pin.isPending || Boolean(stop.error)}
            onClick={() => pin.mutate()}
          >
            {t("pin")}
          </Button>
        </div>
        {pin.isError && <ErrorBanner message={errorText(pin.error)} />}
      </Section>
      <Summary result={result} />
    </div>
  );
}
