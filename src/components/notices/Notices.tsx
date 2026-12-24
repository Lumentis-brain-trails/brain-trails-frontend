"use client";

/**
 * Notifications: what is new for the person, behind the bell on Today. A message from
 * the clinic while it is news, the monthly round when it is ready; and, always, the
 * ways to the messages with the clinic and to the reminders' settings. Nothing here
 * counts or nags: when there is nothing, it says so.
 *
 * Twin of the phone app's `NoticesScreen`.
 */
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Card,
  GlassIcon,
  IconDisc,
  Initials,
  ListRow,
  Notice,
  Panel,
  Rows,
  TextLink,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { useFeature } from "@/lib/features";
import { useFrankPrefs } from "@/lib/frankMessages";
import { useMyMessages } from "@/lib/messages";
import { useProgress } from "@/lib/progress";
import {
  type MyProgram,
  useTrainingScreens,
  useTrainingView,
} from "@/lib/programs";
import { latestMessage } from "@/lib/today";

export type News =
  | { kind: "message"; message: MyProgram["messages"][number] }
  | { kind: "check" };

/**
 * What is new now, the clinic's word first; `ready` once it is known, so the page never
 * says "nothing new" while it is still asking.
 */
export function useNotices(): { ready: boolean; items: News[] } {
  const on = useTrainingScreens();
  const view = useTrainingView(on === true);
  const program = view.kind === "program" ? view.program : null;
  const progress = useProgress(program !== null);
  const [now] = useState(() => new Date());
  const items: News[] = [];
  const message = program ? latestMessage(program.messages, now) : null;
  if (message) items.push({ kind: "message", message });
  if (progress.data?.check?.due) items.push({ kind: "check" });
  const asking =
    on === null ||
    (on && view.kind === "loading") ||
    (program !== null && progress.isPending);
  return { ready: !asking, items };
}

export function Notices() {
  const t = useTranslations("app.notices");
  const tToday = useTranslations("app.today");
  const tMe = useTranslations("app.me");
  const { ready, items } = useNotices();
  const thread = useMyMessages().data;
  const reminders = useFrankPrefs(useFeature("engagement")).data;
  return (
    <SubPage title={t("title")} back="/today">
      {ready && items.length === 0 && <Notice>{t("none")}</Notice>}
      {items.map((notice) =>
        notice.kind === "message" ? (
          <Panel
            key="message"
            as="section"
            tone="strong"
            className="flex flex-col gap-2.5"
          >
            <div className="flex items-center gap-3">
              <Initials name={notice.message.organisation} size={48} />
              <h2 className="g-heading m-0 min-w-0">
                {tToday("message", { name: notice.message.organisation })}
              </h2>
            </div>
            <p className="g-body m-0 whitespace-pre-line">
              {notice.message.body}
            </p>
            {thread?.enabled && (
              <div>
                <TextLink href="/messages">{tToday("answer")}</TextLink>
              </div>
            )}
          </Panel>
        ) : (
          <Card
            key="check"
            tone="sun"
            href="/progress"
            arrow
            art={
              <IconDisc>
                <GlassIcon name="progress" size={28} />
              </IconDisc>
            }
            title={t("check")}
          />
        )
      )}
      {(thread?.enabled || reminders?.enabled) && (
        <Rows>
          {thread?.enabled && (
            <ListRow title={tMe("messages")} href="/messages" />
          )}
          {reminders?.enabled && (
            <ListRow title={t("settings")} href="/account/reminders" />
          )}
        </Rows>
      )}
    </SubPage>
  );
}
