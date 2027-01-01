"use client";

/** Choosing who keeps the person company: one of the five, saved at once. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Portrait } from "@/components/cast/Character";
import { NAME, WHO, type Who } from "@/components/cast/shapes";
import { Notice, RadioRows } from "@/components/glass";
import { api } from "@/lib/api";
import { useErrorMessage } from "@/lib/errorMessage";
import { ME_QUERY_KEY, useCompanion } from "@/lib/me";
import type { UserInfo } from "@/lib/types";

export function ChooseCompanion() {
  const t = useTranslations("app.me.companion");
  const tCast = useTranslations("cast.who");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const companion = useCompanion();
  const save = useMutation({
    mutationFn: (who: Who) =>
      api.put<UserInfo>("auth/me/companion", { companion: who }),
    // Shown at once; a refusal puts the old one back and says why. Only the companion
    // changes: the answer of this call does not carry what `GET /auth/me` says of the
    // person's room (their shell, their clinic, their second factor), so it never takes
    // the place of what is known about them.
    onMutate: (who) => {
      const before = queryClient.getQueryData<UserInfo>(ME_QUERY_KEY);
      if (before)
        queryClient.setQueryData(ME_QUERY_KEY, { ...before, companion: who });
      return before;
    },
    onError: (_error, _who, before) =>
      queryClient.setQueryData(ME_QUERY_KEY, before),
  });
  return (
    <>
      {save.isError && (
        <Notice kind="problem">{errorMessage(save.error)}</Notice>
      )}
      <RadioRows
        legend={t("title")}
        value={companion}
        onChange={(who) => save.mutate(who)}
        options={WHO.map((who) => ({
          value: who,
          title: NAME[who],
          text: `${tCast(`${who}.trait`)}. ${tCast(`${who}.style`)}`,
          art: <Portrait who={who} size={64} />,
        }))}
      />
    </>
  );
}
