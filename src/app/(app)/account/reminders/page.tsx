"use client";

/** When and where the group writes (backend V5-0005), every change saved at once. */
import { useTranslations } from "next-intl";
import { WEEKDAYS, useReminders } from "@/components/account/useReminders";
import {
  BigButton,
  Notice,
  Panel,
  Rows,
  SectionTitle,
  SwitchRow,
  TextField,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import {
  browserTimeZone,
  hhmm,
  kindKeys,
  shiftTime,
} from "@/lib/frankMessages";

export default function RemindersPage() {
  const t = useTranslations("app.me.reminders");
  const tFrank = useTranslations("frank");
  const reminders = useReminders();
  if (!reminders) return <SubPage title={t("title")}>{null}</SubPage>;
  const { data, busy, error, change, toggleDay, toggleKind, push } = reminders;
  // one this page has no words for yet is not a switch anybody could understand
  const kinds = data.kinds.flatMap((kind) => {
    const key = kindKeys(kind).find((k) => tFrank.has(`kind.${k}` as never));
    return key ? [{ kind, name: tFrank(`kind.${key}` as never) }] : [];
  });
  return (
    <SubPage title={t("title")} below={t("text")}>
      {error && <Notice kind="problem">{error}</Notice>}
      <Panel as="section" tone="strong" className="flex flex-col gap-4">
        <SectionTitle>{t("days")}</SectionTitle>
        <div
          role="group"
          aria-label={t("days")}
          className="flex flex-wrap gap-2"
        >
          {WEEKDAYS.map((day) => (
            <label key={day} className="g-chip g-focus">
              <input
                type="checkbox"
                className="sr-only"
                checked={data.days.includes(day)}
                onChange={() => toggleDay(day)}
              />
              {tFrank(`weekday.${day}`)}
            </label>
          ))}
        </div>
      </Panel>
      <Panel as="section" tone="strong" className="flex flex-col gap-3">
        <SectionTitle>{t("at")}</SectionTitle>
        <p
          className="g-title m-0 text-center"
          aria-live="polite"
          aria-label={`${t("at")}: ${hhmm(data.at)}`}
        >
          {hhmm(data.at)}
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <BigButton
            kind="quiet"
            onClick={() => change({ at: shiftTime(data.at, -30) })}
          >
            {t("earlier")}
          </BigButton>
          <BigButton
            kind="quiet"
            onClick={() => change({ at: shiftTime(data.at, 30) })}
          >
            {t("later")}
          </BigButton>
        </div>
      </Panel>
      <Panel as="section" className="flex flex-col gap-4">
        <SectionTitle>{tFrank("quiet")}</SectionTitle>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9em,1fr))] gap-3">
          <TextField
            label={tFrank("quietStart")}
            type="time"
            value={hhmm(data.quiet_start)}
            onChange={(e) =>
              e.target.value && change({ quiet_start: e.target.value })
            }
          />
          <TextField
            label={tFrank("quietEnd")}
            type="time"
            value={hhmm(data.quiet_end)}
            onChange={(e) =>
              e.target.value && change({ quiet_end: e.target.value })
            }
          />
        </div>
        <p className="g-small m-0">
          {tFrank("timezone", { zone: browserTimeZone(data.timezone) })}
        </p>
      </Panel>
      <Rows label={tFrank("channels")} heading>
        <SwitchRow
          title={t("email")}
          hint={t("emailHint")}
          checked={data.email}
          onChange={(email) => change({ email })}
        />
        {push?.support === "supported" && (
          <SwitchRow
            title={tFrank("push.label")}
            hint={t("pushHint")}
            checked={push.on}
            disabled={busy}
            onChange={push.set}
          />
        )}
        {push?.support === "add_to_home_screen" && (
          <p className="g-row g-small m-0">{tFrank("push.ios")}</p>
        )}
      </Rows>
      {kinds.length > 0 && (
        <Rows label={t("kinds")} heading>
          {kinds.map(({ kind, name }) => (
            <SwitchRow
              key={kind}
              title={name}
              checked={!data.unsubscribed.includes(kind)}
              onChange={(on) => toggleKind(kind, on)}
            />
          ))}
        </Rows>
      )}
    </SubPage>
  );
}
