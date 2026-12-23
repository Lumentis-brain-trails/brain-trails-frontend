"use client";

/** My data: the account's own cards (`DataCards`), on the glass. */
import { useTranslations } from "next-intl";
import { DataCards } from "@/components/account/DataCards";
import { InvitationsCard } from "@/components/account/InvitationsCard";
import { SchoolCard } from "@/components/account/SchoolCard";
import { SubPage } from "@/components/me/SubPage";
import { useFeature } from "@/lib/features";
import { useMe } from "@/lib/me";

export default function DataPage() {
  const t = useTranslations("app.me.data");
  const me = useMe().data;
  const multi = useFeature("workspaces_multi");
  const schools = useFeature("schools");
  const client = me?.shell === "client";
  return (
    <SubPage title={t("title")} trail={false}>
      {me && (
        <div className="g-cards flex flex-col gap-6">
          {multi && <InvitationsCard />}
          <DataCards client={client} />
          {schools && !client && <SchoolCard />}
        </div>
      )}
    </SubPage>
  );
}
