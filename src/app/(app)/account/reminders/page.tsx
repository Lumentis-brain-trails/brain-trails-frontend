"use client";

/** When and where the group writes (backend V5-0005), every change saved at once. */
import { useTranslations } from "next-intl";
import { WEEKDAYS, useReminders } from "@/components/account/useReminders";
import {
  Notice,
  Panel,
  Rows,
  SectionTitle,
  SwitchRow,
  TextField,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { browserTimeZone, hhmm } from "@/lib/frankMessages";

export default function RemindersPage() {
  const t = useTranslations("app.me.reminders");
  const tFrank = useTranslations("frank");
  const reminders = useReminders();
  if (!reminders) return <SubPage title={t("title")}>{null}</SubPage>;
  const { data, busy, error, change, toggleDay, toggleKind, push } = reminders;
  return (
    <SubPage title={t("title")} below={t("text")}>
      {error && <Notice kind="problem">{error}</Notice>}
      <Panel as="section" className="flex flex-col gap-4">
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
                disabled={busy}
                onChange={() => toggleDay(day)}
              />
              {tFrank(`weekday.${day}`)}
            </label>
          ))}
        </div>
        <TextField
          label={t("at")}
          type="time"
          value={hhmm(data.at)}
          disabled={busy}
          onChange={(e) => e.target.value && change({ at: e.target.value })}
        />
      </Panel>
      <Panel as="section" className="flex flex-col gap-4">
        <SectionTitle>{tFrank("quiet")}</SectionTitle>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9em,1fr))] gap-3">
          <TextField
            label={tFrank("quietStart")}
            type="time"
            value={hhmm(data.quiet_start)}
            disabled={busy}
            onChange={(e) =>
              e.target.value && change({ quiet_start: e.target.value })
            }
          />
          <TextField
            label={tFrank("quietEnd")}
            type="time"
            value={hhmm(data.quiet_end)}
            disabled={busy}
            onChange={(e) =>
              e.target.value && change({ quiet_end: e.target.value })
            }
          />
        </div>
        <p className="g-small m-0">
          {tFrank("timezone", { zone: browserTimeZone(data.timezone) })}
        </p>
      </Panel>
      <Rows label={tFrank("channels")}>
        <SwitchRow
          title={tFrank("email")}
          checked={data.email}
          disabled={busy}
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
      <Rows label={t("kinds")}>
        {/* one this app has no words for yet is not a switch anybody could understand */}
        {data.kinds
          .filter((kind) => tFrank.has(`kind.${kind}` as never))
          .map((kind) => (
            <SwitchRow
              key={kind}
              title={tFrank(`kind.${kind}` as never)}
              checked={!data.unsubscribed.includes(kind)}
              disabled={busy}
              onChange={(on) => toggleKind(kind, on)}
            />
          ))}
      </Rows>
    </SubPage>
  );
}
