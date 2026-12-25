"use client";

/**
 * Where an invitation link lands (backend V4-0001, sprint T2): `/join?token=...`.
 *
 * The page first asks what the link offers - public, since the person may have no
 * account yet - and says which organisation, which seat, and which address it was sent
 * to. Signed in, one button takes the seat; signed out, it sends them to sign in or to
 * register with that address and brings them back here. The token goes to the API in a
 * request body, never in a path, and leaves the address bar as soon as it is read
 * (`useJoinToken`).
 *
 * Accepting chooses the organisation as the current workspace and opens the app there.
 *
 * A patient's or participant's invitation (relation `client`, backend T3) is another
 * door: with no account yet, the person sets a password, says they are of age and agrees
 * to the processing right here, and lands on Today - their clinic's invitation stands for
 * the beta application. With an account, they sign in and accept. A clinic's invitation
 * says what the clinic will see before there is any account (plan V6, step 4.4): the
 * list's version goes with the acceptance, and without it there is no account.
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { WayBack } from "@/components/me/WayBack";
import { Suspense, useState } from "react";
import { SeesList } from "@/components/clinic/SeesList";
import {
  BigButton,
  GlassRoot,
  Initials,
  Notice,
  Panel,
  Rows,
  Screen,
  SwitchRow,
  TextField,
  TextLink,
  Title,
} from "@/components/glass";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useFormatLocale } from "@/i18n/formatLocale";
import { learnAccount, signIn } from "@/lib/account";
import { ApiRequestError, api } from "@/lib/api";
import type { components } from "@/lib/api-types";
import { unknownSees } from "@/lib/clinic";
import { useErrorMessage } from "@/lib/errorMessage";
import { FIRST } from "@/lib/surface";
import { formatDate } from "@/lib/format";
import {
  forgetJoinToken,
  rememberJoinToken,
  useJoinToken,
} from "@/lib/joinToken";
import { useTextSize } from "@/lib/look";
import { useSignOut } from "@/lib/signOut";
import type { UserInfo } from "@/lib/types";
import { expectWelcome } from "@/lib/welcome";
import { type Workspace, selectWorkspace } from "@/lib/workspace";

type Preview = components["schemas"]["InvitationPreview"];

/**
 * Whether someone is signed in, and as whom. Not through `api`: a 401 there sends the
 * visitor to sign in, and here it only means "nobody yet" - the page offers both doors.
 */
function useWhoIsHere() {
  return useQuery({
    queryKey: ["join-me"],
    queryFn: () =>
      learnAccount(async () => {
        const response = await fetch("/api/backend/auth/me");
        return response.ok ? ((await response.json()) as UserInfo) : null;
      }),
    retry: false,
  });
}

/** Back, in every state of the page; and Today, for whoever is signed in already. */
function JoinWays() {
  const signedIn = useWhoIsHere().data != null;
  return <WayBack href={signedIn ? "/today" : "/"} home={signedIn} />;
}

function JoinContent() {
  const { token, ready } = useJoinToken();
  const t = useTranslations("join");
  const tKinds = useTranslations("workspaces.kinds");
  const tSeats = useTranslations("workspaces.seats");
  const errorMessage = useErrorMessage();
  const locale = useFormatLocale();

  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => api.post<Preview>("invitations/lookup", { token }),
    enabled: token.length >= 16,
    retry: false,
  });
  const me = useWhoIsHere();
  const accept = useMutation({
    mutationFn: () =>
      api.post<Workspace>("invitations/accept", {
        token,
        accepted_version: preview.data?.sees_version ?? null,
      }),
    onSuccess: (workspace) => {
      const client = preview.data?.relation === "client";
      if (!client) selectWorkspace(workspace.id);
      forgetJoinToken();
      // A full load: every list is scoped to the workspace, none may show the old one.
      window.location.assign(
        !client && preview.data?.workspace_kind === "practice"
          ? FIRST.clinic
          : FIRST.glass
      );
    },
  });

  // Signing out forgets the invitation as well, since it may be another person's; here it
  // is what the page is about, so it is kept and the page read again with nobody in.
  const signOut = useSignOut();
  const leaveAccount = async () => {
    await signOut("/join").catch(() => undefined);
    rememberJoinToken(token);
    window.location.reload();
  };

  if (!ready) return null;
  if (token.length < 16)
    return <Notice kind="problem">{t("missingToken")}</Notice>;
  if (preview.isLoading) return <Notice>{t("loading")}</Notice>;
  if (preview.isError)
    return <Notice kind="problem">{errorMessage(preview.error)}</Notice>;
  const offer = preview.data;
  if (!offer) return null;

  // the token stays in this tab's storage, never in a URL (`src/lib/joinToken.ts`)
  const here = "/join";
  const kind = tKinds(offer.workspace_kind as "practice" | "lab");
  if (offer.relation === "client")
    return (
      <ClientJoin
        token={token}
        offer={offer}
        signedIn={me.data ?? null}
        accept={() => accept.mutate()}
        accepting={accept.isPending}
        acceptError={accept.error}
        lookAgain={() => {
          accept.reset();
          void preview.refetch();
        }}
        onSignOut={() => void leaveAccount()}
      />
    );
  const sameAccount =
    me.data != null &&
    me.data.email.toLowerCase() === offer.email.toLowerCase();

  return (
    <Panel tone="strong" className="flex flex-col gap-4">
      <div>
        <p className="g-small m-0 font-bold">{kind}</p>
        <Title>{offer.workspace_name}</Title>
      </div>
      <p className="g-body m-0">
        {t("offer", {
          email: offer.email,
          seat: tSeats(offer.relation as "admin" | "member"),
        })}
      </p>
      {offer.state !== "open" ? (
        <Closed state={offer.state} />
      ) : me.data == null ? (
        <>
          <BigButton href={`/login?from=${encodeURIComponent(here)}`}>
            {t("signIn")}
          </BigButton>
          <BigButton kind="quiet" href="/register">
            {t("register", { email: offer.email })}
          </BigButton>
          <p className="g-small m-0">
            {t("expires", { date: formatDate(offer.expires_at, locale) })}
          </p>
        </>
      ) : sameAccount ? (
        <>
          {accept.isError && (
            <Notice kind="problem">{errorMessage(accept.error)}</Notice>
          )}
          <BigButton
            onClick={() => accept.mutate()}
            disabled={accept.isPending}
          >
            {t("accept", { name: offer.workspace_name })}
          </BigButton>
        </>
      ) : (
        <Notice kind="problem">
          {t("otherAccount", {
            current: me.data.email,
            invited: offer.email,
          })}
        </Notice>
      )}
    </Panel>
  );
}

function Closed({ state }: { state: string }) {
  const t = useTranslations("join");
  return (
    <Notice kind="problem">
      {t(`closed.${state as "accepted" | "revoked" | "expired"}`)}
    </Notice>
  );
}

/** The list moved between the page and the tap: it is read again, never agreed unseen. */
const listMoved = (error: unknown) =>
  error instanceof ApiRequestError &&
  error.error.code === "acceptance_required";

/**
 * A patient's or participant's invitation: open an account from the link, or accept
 * with the one they have. The address is fixed - it is the one the link reached.
 */
function ClientJoin({
  token,
  offer,
  signedIn,
  accept,
  accepting,
  acceptError,
  lookAgain,
  onSignOut,
}: {
  token: string;
  offer: Preview;
  signedIn: UserInfo | null;
  accept: () => void;
  accepting: boolean;
  acceptError: unknown;
  lookAgain: () => void;
  /** Leave the account that is not the invited one, and stay on the invitation. */
  onSignOut: () => void;
}) {
  const t = useTranslations("join");
  const tRegister = useTranslations("public.register");
  const tLogin = useTranslations("public.login");
  const tAccept = useTranslations("app.accept");
  const errorMessage = useErrorMessage();
  const locale = useFormatLocale();
  // the language this form is read in: the account's first, as on registration
  const language = useLocale();
  const [password, setPassword] = useState("");
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [keep, setKeep] = useState(true); // as on the sign-in page
  // the token stays in this tab's storage, never in a URL (`src/lib/joinToken.ts`)
  const here = "/join";
  const register = useMutation({
    mutationFn: async () => {
      await api.post("invitations/register", {
        token,
        password,
        adult,
        consent,
        locale: language,
        accepted_version: offer.sees_version ?? null,
      });
      // a new account, made here: its first Today opens the welcome
      expectWelcome(offer.email);
      await signIn(offer.email, password, { keepSignedIn: keep });
    },
    onSuccess: () => {
      forgetJoinToken();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/today");
    },
  });
  const same =
    signedIn != null &&
    signedIn.email.toLowerCase() === offer.email.toLowerCase();

  const name = offer.workspace_name;
  const sees = offer.sees ?? [];
  // something on the list this page has no words for: nobody agrees to it unread
  const unreadable = unknownSees(sees);
  const failure = register.error ?? acceptError;
  const readAgain = () => {
    register.reset();
    lookAgain();
  };

  return (
    <>
      <Panel tone="strong" className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Initials name={name} />
          <Title>{name}</Title>
        </div>
        <p className="g-body m-0">
          {t(sees.includes("games") ? "client.offerClinic" : "client.offer", {
            name,
          })}
        </p>
        <p className="g-small m-0 break-words">
          {t("client.address", { email: offer.email })}
        </p>
      </Panel>

      {offer.state !== "open" ? (
        <Closed state={offer.state} />
      ) : unreadable ? (
        <Notice title={tAccept("oldTitle")}>{tAccept("oldText")}</Notice>
      ) : (
        <>
          {sees.length > 0 && (
            <Panel as="section" tone="strong" className="flex flex-col gap-3">
              <h2 className="g-heading m-0">{t("client.sees", { name })}</h2>
              <SeesList sees={sees} />
              <p className="g-small m-0">
                {t(
                  same || offer.has_account ? "client.levels" : "client.change"
                )}
              </p>
            </Panel>
          )}
          {failure != null &&
            (listMoved(failure) ? (
              <Notice
                kind="problem"
                action={
                  <button type="button" className="g-link" onClick={readAgain}>
                    {t("client.again")}
                  </button>
                }
              >
                {t("client.moved")}
              </Notice>
            ) : (
              <Notice kind="problem">{errorMessage(failure)}</Notice>
            ))}
          {signedIn != null && !same ? (
            <Panel tone="strong" className="flex flex-col gap-3">
              <p className="g-body m-0 break-words">
                {t("otherAccount", {
                  current: signedIn.email,
                  invited: offer.email,
                })}
              </p>
              <BigButton kind="quiet" onClick={onSignOut}>
                {t("signOut")}
              </BigButton>
            </Panel>
          ) : same ? (
            <BigButton onClick={accept} disabled={accepting}>
              {t(sees.length > 0 ? "client.agree" : "client.accept")}
            </BigButton>
          ) : offer.has_account ? (
            <BigButton href={`/login?from=${encodeURIComponent(here)}`}>
              {t("client.signIn")}
            </BigButton>
          ) : (
            <form
              // a submit before the page's script has loaded must not put what was typed in the address
              method="post"
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                register.mutate();
              }}
            >
              <Panel tone="strong" className="flex flex-col gap-4">
                <TextField
                  label={t("client.password")}
                  hint={t("client.passwordHint")}
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={200}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <p className="g-small m-0">
                  {tRegister.rich("consent.core", {
                    link: (chunks) => (
                      <Link
                        className="font-bold underline"
                        href="/privacy?in=tab"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {chunks}
                      </Link>
                    ),
                    hidden: (chunks) => (
                      <span className="sr-only">{chunks}</span>
                    ),
                  })}
                </p>
              </Panel>
              <Rows label={t("client.confirm")}>
                <SwitchRow
                  title={t("client.adult")}
                  checked={adult}
                  onChange={setAdult}
                />
                <SwitchRow
                  title={tRegister("consent.coreTick")}
                  checked={consent}
                  onChange={setConsent}
                />
              </Rows>
              <Rows label={tLogin("keep")}>
                <SwitchRow
                  title={tLogin("keep")}
                  hint={tLogin("keepHint")}
                  checked={keep}
                  onChange={setKeep}
                />
              </Rows>
              <BigButton
                type="submit"
                disabled={
                  password.length < 10 ||
                  !adult ||
                  !consent ||
                  register.isPending
                }
              >
                {t(sees.length > 0 ? "client.agreeCreate" : "client.create")}
              </BigButton>
              <p className="g-small g-on-sky m-0 text-center">
                {t("expires", { date: formatDate(offer.expires_at, locale) })}
              </p>
            </form>
          )}
        </>
      )}
    </>
  );
}

export default function JoinPage() {
  const text = useTextSize();
  const t = useTranslations("public.footer");
  return (
    <GlassRoot text={text}>
      <Screen horizon={170}>
        <JoinWays />
        <Suspense>
          <JoinContent />
        </Suspense>
        <Panel className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <TextLink href="/privacy">{t("privacy")}</TextLink>
          <LanguageSwitch />
        </Panel>
      </Screen>
    </GlassRoot>
  );
}
