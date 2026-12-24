"use client";

/**
 * The floating bar with the places of this account. It shows what it is given: which
 * places exist for whom is the shell's to decide, and a place somebody cannot use is
 * absent, never greyed. Inside a wide `Screen` it stands on the left as a column, and
 * only there shows `brand` and `person`.
 */
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Panel } from "./Panel";
import { GlassIcon, type GlassIconName } from "./icons";

export interface Place {
  href: string;
  label: string;
  icon: GlassIconName;
  current?: boolean;
  /** Something new there, in words for a screen reader ("1 new message"). */
  news?: string;
}

export function BottomBar({
  places,
  brand,
  person,
}: {
  places: Place[];
  brand?: React.ReactNode;
  person?: React.ReactNode;
}) {
  const t = useTranslations("glass");
  return (
    <Panel
      as="nav"
      aria-label={t("places")}
      tone="strong"
      pad={false}
      className="g-bar"
    >
      {brand && <div className="g-bar-brand">{brand}</div>}
      <div className="g-bar-places">
        {places.map(({ href, label, icon, current, news }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className="g-bar-place pressable"
          >
            <span className="g-bar-icon">
              <GlassIcon name={icon} size={25} />
              {news && <span className="g-dot" aria-hidden />}
            </span>
            {label}
            {news && <span className="sr-only">{news}</span>}
          </Link>
        ))}
      </div>
      {person && <div className="g-bar-person">{person}</div>}
    </Panel>
  );
}
