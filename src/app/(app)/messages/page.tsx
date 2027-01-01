"use client";

/**
 * Messages with the clinic (plan V6, sprint 4, gap L22): short, both ways, answered
 * within the days the clinic chose. The line for anything urgent is always there and
 * cannot be put away; nothing is said about whether a message was read.
 */
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  BigButton,
  Message,
  Notice,
  Panel,
  SectionTitle,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { ApiRequestError } from "@/lib/api";
import { useFormatLocale } from "@/i18n/formatLocale";
import { useErrorMessage } from "@/lib/errorMessage";
import { formatDayTime } from "@/lib/format";
import {
  MESSAGE_MAX,
  type MyThread,
  useMyMessages,
  useSendMyMessage,
} from "@/lib/messages";

/** How many are open on arrival, so the newest and the box to answer are near the top. */
const RECENT = 4;

export default function MessagesPage() {
  const t = useTranslations("app.messages");
  const errorMessage = useErrorMessage();
  const thread = useMyMessages();
  const off =
    thread.data?.enabled === false ||
    (thread.error instanceof ApiRequestError && thread.error.status === 404);
  return (
    <SubPage title={t("title")} below={thread.data?.organisation} back="/today">
      <Panel tone="sun" role="note">
        <p className="g-body m-0 font-bold">{t("urgent")}</p>
      </Panel>
      {off && <Notice>{t("off")}</Notice>}
      {thread.isError && !off && (
        <Notice kind="problem">{errorMessage(thread.error)}</Notice>
      )}
      {thread.data && !off && <Thread thread={thread.data} />}
    </SubPage>
  );
}

function Thread({ thread }: { thread: MyThread }) {
  const t = useTranslations("app.messages");
  const locale = useFormatLocale();
  const errorMessage = useErrorMessage();
  const id = useId();
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const send = useSendMyMessage();
  const body = text.trim();
  return (
    <>
      <Panel as="section" tone="strong" className="flex flex-col gap-3">
        <SectionTitle>{t("thread")}</SectionTitle>
        {thread.messages.length === 0 && (
          <p className="g-body m-0">
            {t("empty", { name: thread.organisation })}
          </p>
        )}
        {!all && thread.messages.length > RECENT && (
          <BigButton kind="quiet" onClick={() => setAll(true)}>
            {t("earlier")}
          </BigButton>
        )}
        {/* newest first from the server; read top to bottom like a letter */}
        {(all ? [...thread.messages] : thread.messages.slice(0, RECENT))
          .reverse()
          .map((message) => (
            <Message
              key={message.id}
              mine={message.side === "patient"}
              by={t("by", {
                who:
                  message.side === "patient"
                    ? t("you")
                    : (message.author ?? thread.organisation),
                // with its hour, as in the phone app: two messages of one day say which came first
                date: formatDayTime(message.created_at, locale),
              })}
            >
              <span className="whitespace-pre-line">{message.body}</span>
            </Message>
          ))}
      </Panel>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (body) send.mutate(body, { onSuccess: () => setText("") });
        }}
      >
        <Panel tone="strong" className="flex flex-col gap-2">
          <label htmlFor={id} className="g-body font-bold">
            {t("write")}
          </label>
          <textarea
            id={id}
            className="g-field"
            rows={3}
            maxLength={MESSAGE_MAX}
            value={text}
            aria-describedby={`${id}-when`}
            onChange={(e) => setText(e.target.value)}
          />
          <p id={`${id}-when`} className="g-small m-0">
            {t(thread.waiting ? "waiting" : "when", {
              name: thread.organisation,
              days: thread.reply_days,
            })}
          </p>
          {send.isError && (
            <p role="alert" className="g-body m-0 font-bold">
              {errorMessage(send.error)}
            </p>
          )}
          <BigButton type="submit" disabled={!body || send.isPending}>
            {t("send")}
          </BigButton>
        </Panel>
      </form>
    </>
  );
}
