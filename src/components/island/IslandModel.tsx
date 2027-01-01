"use client";

/**
 * The island as the picture of its 3D model (backend decision V6-0009): the render the
 * backend made of this drawing of the map, whole and still, with the flag of the chosen
 * place stood on it by the camera's own numbers (`lib/islandPicture.ts`, the phone
 * app's file). The phone app's island page shows the same picture the same way.
 *
 * The picture's link lasts a few minutes: one that does not come (`onLost`) leaves the
 * island this browser draws by itself.
 */
import { useMemo } from "react";
import { type Island, terrainOf } from "@/lib/island";
import { type IslandPicture, modelRatio, onModel } from "@/lib/islandPicture";
import styles from "./island.module.css";

export function IslandModel({
  island,
  picture,
  selected,
  label,
  onLost,
}: {
  island: Island;
  picture: IslandPicture;
  /** The id of the place the flag stands on. */
  selected: string | null;
  /** The picture in words: it says which places there are. */
  label: string;
  onLost: () => void;
}) {
  const terrain = useMemo(() => terrainOf(island), [island]);
  const spot = selected ? terrain.spots[selected] : undefined;
  const at = spot ? onModel(picture, spot) : null;
  return (
    <div className={styles.stage}>
      <div
        className={styles.model}
        style={{ aspectRatio: modelRatio(picture) }}
        role="img"
        aria-label={label}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a presigned render, shown as it is */}
        <img
          data-testid="island-model"
          src={picture.url}
          alt=""
          draggable={false}
          onError={onLost}
        />
        {at && (
          <svg
            data-testid="flag"
            className={styles.flag}
            style={{ left: `${at.left * 100}%`, top: `${at.top * 100}%` }}
            width={30}
            height={40}
            viewBox="0 0 30 40"
            aria-hidden
          >
            <path
              d="M3 2 V38"
              stroke="var(--p-ink)"
              strokeWidth={3}
              strokeLinecap="round"
            />
            <path d="M4.5 3 L27 10 L4.5 17 Z" fill="var(--p-orange)" />
          </svg>
        )}
      </div>
    </div>
  );
}
