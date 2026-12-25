"use client";

/**
 * Whether a clinic's patients may write, and within how many days it usually answers
 * (plan V6, sprint 4). Everyone on the staff reads it; an owner or an admin changes it.
 * Switched off, messages are absent from the patients' app, not greyed.
 */
import { useTranslations } from "next-intl";
import {
  Card,
  ErrorBanner,
  ListRow,
  SectionTitle,
  Select,
} from "@/components/ui";
import { useErrorMessage } from "@/lib/errorMessage";
import { useMessageSettings, useSaveMessageSettings } from "@/lib/messages";

const DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function MessageSettingsCard({
  workspaceId,
  manager,
}: {
  workspaceId: string;
  manager: boolean;
}) {
  const t = useTranslations("therapy.messageSettings");
  const errorMessage = useErrorMessage();
  const settings = useMessageSettings(workspaceId);
  const save = useSaveMessageSettings(workspaceId);
  if (!settings.data) return null;
  const { enabled, reply_days } = settings.data;
  const fixed = !manager || save.isPending;
  return (
    <section className="mt-10">
      <SectionTitle>{t("title")}</SectionTitle>
      {save.isError && <ErrorBanner message={errorMessage(save.error)} />}
      <Card inset>
        <ListRow className="justify-between gap-4">
          <label htmlFor="messages-on" className="min-w-0">
            <span className="block">{t("enabled")}</span>
            <span className="type-caption text-ink-3">{t("enabledHint")}</span>
          </label>
          <input
            id="messages-on"
            type="checkbox"
            className="h-5 w-5 flex-none rounded-md accent-(--accent)"
            checked={enabled}
            disabled={fixed}
            onChange={(e) =>
              save.mutate({ enabled: e.target.checked, reply_days })
            }
          />
        </ListRow>
        {enabled && (
          <ListRow className="justify-between gap-4">
            <label htmlFor="messages-days" className="min-w-0">
              <span className="block">{t("days")}</span>
              <span className="type-caption text-ink-3">{t("daysHint")}</span>
            </label>
            <Select
              id="messages-days"
              className="w-36 flex-none"
              value={reply_days}
              disabled={fixed}
              onChange={(e) =>
                save.mutate({ enabled, reply_days: Number(e.target.value) })
              }
            >
              {DAYS.map((days) => (
                <option key={days} value={days}>
                  {t("dayCount", { days })}
                </option>
              ))}
            </Select>
          </ListRow>
        )}
      </Card>
    </section>
  );
}
