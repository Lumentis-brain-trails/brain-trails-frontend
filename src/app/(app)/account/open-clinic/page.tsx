"use client";

/**
 * Asking for a clinic (backend V4-0001), from the person's own room: a name, and the
 * requests already made with what became of them. A clinic is the one organisation the
 * app has (backend ADR V6-0005); an admin approves each request by hand, and the clinic
 * then appears among the places to work in.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  BigButton,
  ListRow,
  Notice,
  Panel,
  Rows,
  SectionTitle,
  TextField,
} from "@/components/glass";
import { SubPage } from "@/components/me/SubPage";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { useFeature } from "@/lib/features";
import {
  WORKSPACES_QUERY_KEY,
  type Workspace,
  useWorkspaces,
} from "@/lib/workspace";

type Status = "pending" | "active" | "rejected" | "archived";

export default function OpenClinicPage() {
  const t = useTranslations("app.me");
  const errorMessage = useErrorMessage();
  const enabled = useFeature("workspaces_multi");
  const queryClient = useQueryClient();
  const workspaces = useWorkspaces();
  const [name, setName] = useState("");
  const send = useMutation({
    mutationFn: () =>
      api.post<Workspace>("workspaces", {
        kind: "practice",
        name: name.trim(),
      }),
    onSuccess: () => {
      setName("");
      void queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEY });
    },
  });
  const clinics = (
    Array.isArray(workspaces.data) ? workspaces.data : []
  ).filter((w) => w.kind === "practice");

  return (
    <SubPage title={t("askClinic")} trail={false}>
      {!enabled ? (
        <Notice>{t("askClinicOff")}</Notice>
      ) : (
        <>
          <Panel
            as="form"
            tone="strong"
            className="flex flex-col gap-4"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault();
              if (name.trim().length >= 2) send.mutate();
            }}
          >
            <p className="g-body m-0">{t("askClinicIntro")}</p>
            <TextField
              label={t("askClinicName")}
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
            {send.isError && (
              <Notice kind="problem">{errorMessage(send.error)}</Notice>
            )}
            {send.isSuccess && <Notice>{t("askClinicSent")}</Notice>}
            <BigButton
              type="submit"
              disabled={send.isPending || name.trim().length < 2}
            >
              {t("askClinicSend")}
            </BigButton>
          </Panel>
          <section className="flex flex-col gap-2">
            <SectionTitle className="g-on-sky px-1">
              {t("askClinicYours")}
            </SectionTitle>
            {clinics.length === 0 ? (
              <Notice>{t("askClinicNone")}</Notice>
            ) : (
              <Rows label={t("askClinicYours")}>
                {clinics.map((w) => (
                  <ListRow
                    key={w.id}
                    title={w.name}
                    value={t(`askClinicStatus.${w.status as Status}`)}
                  />
                ))}
              </Rows>
            )}
          </section>
        </>
      )}
    </SubPage>
  );
}
