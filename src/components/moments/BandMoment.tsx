"use client";

/**
 * Putting the headband on, before a session that uses it. Frank's moment whoever the
 * companion is: he always wears it. Three steps, one at a time: how it goes on, the
 * four points, start. There is always the same session without it.
 */
import { useTranslations } from "next-intl";
import {
  BigButton,
  Notice,
  Panel,
  Rows,
  Steps,
  SwitchRow,
} from "@/components/glass";
import { ContactLights } from "@/components/ContactLights";
import type { Headband } from "@/lib/headband";
import { useMuseFailureMessage } from "@/lib/muse/failure";
import { Moment } from "./Moment";

export function BandMoment({
  band,
  onStart,
  onWithout,
}: {
  band: Headband;
  onStart: () => void;
  /** The same session without the headband. */
  onWithout: () => void;
}) {
  const t = useTranslations("app.band");
  const describeFailure = useMuseFailureMessage();
  const { muse, connected } = band;
  const without = (
    <BigButton kind="quiet" onClick={onWithout}>
      {t("without")}
    </BigButton>
  );

  if (!band.supported)
    return (
      <Moment
        key="unsupported"
        moment="before"
        who="frank"
        headband
        title={t("unsupportedTitle")}
        text={t("unsupportedText")}
      >
        <BigButton onClick={onWithout}>{t("without")}</BigButton>
      </Moment>
    );

  return (
    <Moment
      key={connected ? "contact" : "connect"}
      moment="before"
      who="frank"
      headband
      title={t(connected ? "contactTitle" : "title")}
      text={connected ? t(muse.allGood ? "contactGood" : "contactWait") : null}
      extra={
        connected ? (
          <Panel solid pad={false}>
            <ContactLights quality={muse.quality} />
          </Panel>
        ) : (
          <>
            <Panel tone="strong">
              <Steps hue="water" items={[t("step1"), t("step2"), t("step3")]} />
            </Panel>
            {muse.failure && (
              <Notice kind="problem">{describeFailure(muse.failure)}</Notice>
            )}
            {band.simulator && (
              <Rows>
                <SwitchRow
                  title={t("simulated")}
                  checked={band.simulator.on}
                  onChange={band.simulator.set}
                />
              </Rows>
            )}
          </>
        )
      }
    >
      {connected ? (
        // starting with a point that does not touch yet is allowed, and said
        <BigButton icon="play" onClick={onStart}>
          {t(muse.allGood ? "start" : "startAnyway")}
        </BigButton>
      ) : (
        <BigButton
          icon="headband"
          onClick={() => void muse.connect()}
          disabled={muse.status === "connecting"}
        >
          {t(muse.status === "connecting" ? "connecting" : "connect")}
        </BigButton>
      )}
      {without}
    </Moment>
  );
}
