"use client";

/**
 * Putting the headband on, before a session that uses it. Frank's moment whoever the
 * companion is: he always wears it. Three steps, one at a time: how it goes on, the
 * four points with one thing to do about them, start. There is always the same session
 * without it, and after two tries that did not connect it is what Frank proposes (guide
 * 04 §7).
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  BackPill,
  BigButton,
  Notice,
  Panel,
  Rows,
  Steps,
  SwitchRow,
} from "@/components/glass";
import type { Headband } from "@/lib/headband";
import { useMuseFailureMessage } from "@/lib/muse/failure";
import { HeadbandFit, useFit } from "./HeadbandFit";
import { Moment } from "./Moment";

/** Tries that do not connect before the day goes on without the headband. */
const TRIES = 2;

export function BandMoment({
  band,
  onStart,
  onWithout,
  onBack,
}: {
  band: Headband;
  onStart: () => void;
  /** The same session without the headband. */
  onWithout: () => void;
  /** To the session's first screen: nothing has started yet. */
  onBack: () => void;
}) {
  const t = useTranslations("app.band");
  const describeFailure = useMuseFailureMessage();
  const { muse, connected } = band;
  const fit = useFit(muse.quality);
  const [tries, setTries] = useState(0);
  const connecting = muse.status === "connecting";
  const enough = tries >= TRIES && muse.failure !== null && !connecting;
  const connect = () => {
    setTries((n) => n + 1);
    void muse.connect();
  };
  const above = <BackPill onClick={onBack} />;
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
        above={above}
        who="frank"
        headband
        title={t("unsupportedTitle")}
        text={t("unsupportedText")}
      >
        <BigButton onClick={onWithout}>{t("without")}</BigButton>
      </Moment>
    );

  if (connected)
    return (
      <Moment
        key="contact"
        moment="before"
        above={above}
        who="frank"
        picture={<HeadbandFit quality={muse.quality} />}
        title={t("contactTitle")}
        text={<span role="status">{fit}</span>}
      >
        {/* starting with a point that does not touch yet is allowed, and said */}
        <BigButton icon="play" onClick={onStart}>
          {t(muse.allGood ? "start" : "startAnyway")}
        </BigButton>
        {without}
      </Moment>
    );

  if (enough)
    return (
      <Moment
        key="enough"
        moment="before"
        above={above}
        who="frank"
        pose="encourage"
        headband
        title={t("enoughTitle")}
        text={t("enoughText")}
      >
        <BigButton icon="play" onClick={onWithout}>
          {t("without")}
        </BigButton>
        <BigButton kind="quiet" icon="headband" onClick={connect}>
          {t("again")}
        </BigButton>
      </Moment>
    );

  return (
    <Moment
      key="connect"
      moment="before"
      above={above}
      who="frank"
      headband
      title={t("title")}
      extra={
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
      }
    >
      <BigButton icon="headband" onClick={connect} disabled={connecting}>
        {t(connecting ? "connecting" : "connect")}
      </BigButton>
      {without}
    </Moment>
  );
}
