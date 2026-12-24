"use client";

/**
 * The moment with Frank, end to end, on an invented headband (backend plan V6, D10).
 *
 * One button plays a minute of rest and a game that goes far from it, in an instant, so
 * Frank comes by the real rule; then the clearing runs on the real engine, in real time,
 * and a switch moves the signal near or far. Nothing is saved: the refusal is remembered
 * for a person who does not exist, and forgotten at every press.
 */
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { MomentWithFrank } from "@/components/moment/MomentWithFrank";
import { simulatedHeadband } from "@/components/moment/simulated";
import { useMoment } from "@/components/moment/useMoment";
import { BigButton, Panel, Segments } from "@/components/glass";

const REST = 2;
const FAR = 12;

export function MomentDemo() {
  const t = useTranslations("admin.gallery.moment");
  const [headband] = useState(() => simulatedHeadband());
  const [events, setEvents] = useState<string[]>([]);
  const [far, setFar] = useState(false);
  const [visit, setVisit] = useState(1);
  const emit = ({ label }: { label: string }) => {
    if (label !== "nf_update") setEvents((all) => [...all, label].slice(-12));
  };
  const frank = useMoment({
    enabled: true,
    person: `gallery-${visit}`,
    signal: headband,
    emit,
  });
  const shown = frank.moment !== null;
  useEffect(() => {
    if (!shown) return;
    const timer = setInterval(() => headband.push(0.1), 100);
    return () => clearInterval(timer);
  }, [headband, shown]);

  function play() {
    headband.setTheta(REST);
    frank.restStarted();
    headband.push(60);
    frank.restEnded();
    frank.roundStarted();
    headband.setTheta(FAR);
    headband.push(90);
    frank.roundEnded({ next: true });
    headband.setTheta(far ? FAR : REST);
  }
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="w-[390px] max-w-full flex-none overflow-hidden rounded-[36px] [&_.g-screen]:min-h-[844px]">
        {frank.moment ? (
          <MomentWithFrank
            {...frank.moment}
            signal={headband}
            emit={emit}
            next={t("next")}
          />
        ) : (
          <Panel solid className="flex min-h-[844px] flex-col justify-end">
            <p className="g-body mt-0 mb-5">{t("intro")}</p>
            <BigButton onClick={play}>{t("play")}</BigButton>
          </Panel>
        )}
      </div>
      <Panel solid className="flex max-w-md flex-1 flex-col gap-4">
        <Segments
          legend={t("signal")}
          value={far ? "far" : "near"}
          onChange={(value) => {
            setFar(value === "far");
            headband.setTheta(value === "far" ? FAR : REST);
          }}
          options={(["near", "far"] as const).map((value) => ({
            value,
            label: t(value),
          }))}
        />
        <BigButton
          kind="quiet"
          onClick={() => {
            setVisit((n) => n + 1);
            setEvents([]);
          }}
        >
          {t("again")}
        </BigButton>
        <div>
          <b className="g-small">{t("events")}</b>
          <ol className="g-small m-0 list-none p-0 font-mono">
            {events.map((label, k) => (
              <li key={k}>{label}</li>
            ))}
          </ol>
        </div>
      </Panel>
    </div>
  );
}
