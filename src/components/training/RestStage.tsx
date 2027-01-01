"use client";

/**
 * A minute of rest inside a session, with a way out: dim at the foot, in two presses, so
 * that a hand that brushes the screen with the eyes closed ends nothing. The minute goes
 * on meanwhile; one that was interrupted this way and then finished says so
 * (`interrupted`), and one the person stopped says `left`, as a game does.
 *
 * The rest itself is the protocol's own block (`BaselineTask`), which has no way out of
 * its own: there an operator stops the run. Twin of the phone app's `RestStage`.
 */
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { BigButton } from "@/components/glass";
import { baselineTaskKind } from "@/components/protocol/kinds/BaselineTask";

const Rest = baselineTaskKind.Renderer;

export function RestStage({
  onComplete,
  ...rest
}: React.ComponentProps<typeof Rest>) {
  const t = useTranslations("training.session");
  const [asking, setAsking] = useState(false);
  const interrupted = useRef(false);
  return (
    <>
      <Rest
        {...rest}
        onComplete={(result) =>
          onComplete(
            interrupted.current
              ? {
                  ...result,
                  summary: { ...result.summary, interrupted: true },
                }
              : result
          )
        }
      />
      <div className="absolute inset-x-6 bottom-5 mx-auto flex max-w-[420px] flex-col gap-2.5">
        {asking ? (
          <>
            <BigButton kind="sun" onClick={() => setAsking(false)}>
              {t("restCarryOn")}
            </BigButton>
            <BigButton
              kind="quiet"
              onClick={() =>
                onComplete({
                  stepId: rest.stepId,
                  taskKind: "baseline",
                  summary: { eyes: rest.config.eyes, left: true },
                })
              }
            >
              {t("stop")}
            </BigButton>
          </>
        ) : (
          <button
            type="button"
            // there for whoever looks for it, and nothing to look at otherwise
            className="g-small mx-auto min-h-14 px-6 text-(--p-star) opacity-60 hover:opacity-100 focus-visible:opacity-100"
            onClick={() => {
              interrupted.current = true;
              setAsking(true);
            }}
          >
            {t("restStop")}
          </button>
        )}
      </div>
    </>
  );
}
