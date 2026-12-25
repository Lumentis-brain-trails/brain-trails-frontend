# CLAUDE.md - brain-trails-frontend

Read this first, then the wiki index:
https://github.com/Lumentis-brain-trails/brain-trails-wiki/blob/main/index.md
(local clone: `../brain-trails-wiki`). Framework rules for this Next.js version:
@AGENTS.md (auto-maintained by `next dev`; read `node_modules/next/dist/docs/` before
touching routing, caching or server/client boundaries).

## What this repo is

Next.js 16 App Router frontend of Brain Trails, deployed by Vercel's git integration
(`main` -> production, `dev`/`beta` -> stable previews). The browser never talks to
the API directly: route handlers under `src/app/api/` are the BFF and hold the JWT in
the httpOnly cookie `bt_token`. This repo is **public** (Vercel Hobby constraint):
nothing secret may ever be committed.

## Code map

| Path                                                                                                            | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/(public)/`                                                                                             | landing, login, register, verify, pending, privacy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/app/(app)/`                                                                                                | home, `protocols` (catalog; `[id]` detail and Play; `[id]/run` headband pre-flight, run with EEG, upload at finish; `media` your uploads, its own section; `[id]/edit` the builder), recordings (`[id]` opens on the comparison view; `[id]/review` and `/neurometrics` redirect there), `landscape` (the Brain Landscape: every recording of the person on one 3D map framed on its main region, backend V3-0013/V3-0017; the sidebar marks it "Redrawn" when `GET /landscape/status` reports an epoch newer than this browser last showed, `src/lib/landscapeStatus.ts`), account; `/library` and `/record` redirect                                                                                            |
| `src/app/(admin)/admin/`                                                                                        | dashboard, `applications` (beta selection board: decide, cohorts; backend V3-0008)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/app/api/backend/[...path]/route.ts`                                                                        | BFF proxy: allow-list `auth/`, `recordings`, `admin/`, `sessions`, `media`, `protocols`, `annotations`, `config`, `taxonomies`, `workspaces`, `landscape`; attaches the cookie JWT; forwards `etag` and `x-next-cursor`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/app/api/auth/{login,logout}/`                                                                              | cookie set/clear                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/middleware.ts`                                                                                             | redirects anonymous visitors of the authenticated areas to `/login`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/lib/api.ts`                                                                                                | browser client (`api.get/post/login/logout`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/lib/schemas.ts`                                                                                            | zod forms (account, profile, upload)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/lib/landscape.ts`                                                                                          | energy field from node positions + masses (mirrors `pipeline/neurometrics/landscape.py`), and the one potential `U = -log(p + epsilon)` the energy layers and the 3D surfaces' Hills/Wells relief share (`wellsOf`, `brainLandscape.ts` `groundOf`; the choice is remembered per page, `relief.ts`)                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/lib/trailPath.ts`                                                                                          | the trail's drawn shape: centripetal Catmull-Rom through the windows, cut into the strokes that colour it; the one definition every renderer draws from                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/lib/types.ts`                                                                                              | API response types: recordings, media and sessions aliased from the generated `api-types.ts`; the rest still by hand                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/lib/workspace.ts`                                                                                          | `useWorkspaces`, `useCurrentWorkspace`, `inWorkspace`: every list call names its workspace (backend V3-0001); no switcher until S22                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/lib/application.ts`, `src/components/application/`                                                         | beta application: zod rules per profile, device/browser/Web Bluetooth detection, the registration step (flag `beta_applications`, strings via next-intl)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/lib/api-types.ts`                                                                                          | generated from the backend's `docs/api/openapi.json` (`npm run api:types`); never edited by hand                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/lib/features.ts`                                                                                           | `useFeature(name)`: flags from `GET /config` (plan V3 deploy table); unknown state = off                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `messages/`, `src/i18n/`                                                                                        | next-intl, English and Italian, **everything keyed** (backend ADR V3-0018): `locales.ts` resolves the language (`bt-locale` cookie -> `Accept-Language` -> `en`, no URL segment); `LanguageSwitch` sets it and stores it on the account, `accountLocale.ts` reconciles the two at sign-in; `messages/en.json` is typed, `it.json` its twin (`messages.test.ts`: same keys, arguments, tags; every message formats); official protocols are keys too (`official.<slug>...`, `src/lib/protocol/official.ts`, resolved at display - stored trees stay canonical); only what a person creates is shown as stored; `no-literal-string` lint on the whole app; dates through `useFormatLocale()`                        |
| `src/lib/timing/`                                                                                               | run-timing probe (dropped frames, onset error); overlay with `?probe=1` outside prod                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `e2e/`, `playwright.config.ts`                                                                                  | Playwright against a real API + worker with the simulated headband (`docs/E2E.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/components/`                                                                                               | `ui.tsx` primitives, `TrailPlot` (the trail on the session's landscape) and `TrailRibbon` (the trail as one smooth stroke, shared by every surface that draws one), `SignalPreview` (uPlot), `UploadDialog`, `AppShell` (sidebar, appearance switch), toasts                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/lib/builder/`                                                                                              | the builder's model: `draft.ts` (pure edits over the tree: insert, move, group, clip widths), `history.ts` (undo/redo as whole drafts), `fields.ts` + `schemas.ts` (the inspector's forms, from the exported block JSON Schema)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/lib/review/timeline.ts`                                                                                    | reading a session back: blocks from `block_start`/`block_end`, and the video's own clock from the onsets' `media_time_ms` (S20)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/lib/protocol/`                                                                                             | the runtime: `tree.ts` + `resolve.ts` (a stored protocol tree + the session seed -> the flat plan), `media.ts` (media ids -> links), `schema.ts`/`registry.ts` (each kind's config), `catalog.ts` (`/protocols` types, `planFor`), `session.ts` (start, plan, finish, capture upload); `schemas/` holds the exported JSON Schema and the official templates (`npm run schemas`; the backend copies them)                                                                                                                                                                                                                                                                                                          |
| `src/app/glass.css`, `src/components/glass/`                                                                    | the glass look of the person who trains (backend plan V6; `docs/DESIGN.md`): tokens under `[data-skin="glass"]` set by `GlassRoot`, `Screen`/`Backdrop`/`Panel` and the pieces the screens are built from. Every colour is one of the Lumentis palette (`--p-*` in `glass.css`, named in `tokens.ts`; the phone app's `docs/PALETTE.md`, change both), one landscape in three moments of the day (`data-scene`; `lib/scene.ts`, `lib/look.ts`, `SceneKeeper`), one face in two weights                                                                                                                                                                                                                            | nothing outside the scope changes (test); every text is measured on the landscape in each moment (`contrast.test.ts`); no red, and no colour outside the palette (`palette.test.ts`); each room keeps its faces (`app/fonts.test.ts`); see them all at `/admin/gallery` |
| `src/components/cast/`, `src/components/coins/`                                                                 | the five people (shapes as data in `shapes/`, limbs computed in `figure.ts`, who says what in `voice.ts`) and the coins of the six games and of the six first try-outs (`trialArt.tsx`, a copy)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | lines are `cast.lines.<moment>.<who>.<variant>`; words never said to an end user: `src/i18n/consumerWords.test.ts`                                                                                                                                                      |
| `src/components/builder/`                                                                                       | timeline, bin, inspectors, publish dialog (`/protocols/[id]/edit`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/components/compare/`, `src/lib/compare/`                                                                   | the recording page's comparison view: two blocks side by side (subgrid columns), each with its trail drawn flat on the session's terrain (`BlockTrail`: softened, on a light blue ground; the 3D `LandscapeSurface` is the Brain Landscape page's), a focus per column (`FocusControls`: a stretch of the block and the kinds of trial to keep; every number recomputed by `GET /recordings/{id}/selection`, backend V3-0017), labels coloured by what was on screen and marked by what was done, the task repainted from the timeline, and rows the reader adds from a menu that explains each (band power, dynamics, task scores with the average person), each cell blue/yellow when its block is higher/lower |
| `src/components/protocol/`                                                                                      | `ProtocolRunner` (one step at a time, stamps every marker) and `kinds/` (one file per block kind: instructions, fixation, baseline, rest, countdown, video, audio, text, questionnaire, quiz, breathing, go/no-go, image sets)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/app/(app)/console/[session]`, `src/app/(app)/run/[session]`, `src/lib/console/`, `src/components/console/` | the operator console on one machine (flag `console`, backend V3-0007): the console owns consent, headband, capture and session and opens the participant's window; `BroadcastChannel` carries the boot (plan + EEG fit, shifted by `performance.timeOrigin`), commands, runner state and markers; the runner's command port is `src/lib/protocol/commands.ts` (every command logged as `operator_command`); live notes are `instant` annotations stamped when typing began                                                                                                                                                                                                                                        |
| `src/lib/muse/`                                                                                                 | Muse driver: `device.ts` (one driver over Web Bluetooth or the native bridge), `nativeBluetooth.ts` (Capacitor BLE dressed as `Bluetooth`), decoders, capture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `capacitor.config.ts`, `ios/`, `shell/`                                                                         | the iOS shell: web view on the deployment + CoreBluetooth, because iOS browsers have no Bluetooth (`docs/IOS_SHELL.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/`                                                                                                         | ENVIRONMENTS, decisions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Commands

```bash
npm install
API_URL=http://localhost:8000 COOKIE_SECURE=false npm run dev
npm run lint && npm run format          # eslint, prettier --check
npm run build && npm run typecheck      # build first: typecheck needs generated route types
npm test                                # vitest with coverage thresholds (85% on lib/api/middleware)
npm run story -- ../brain-trails-app    # copy the story's words, rules, tests and drawings from the phone app
npm run twins -- ../brain-trails-app    # copy the pure modules shared with the phone app as they are
npm run prototypes -- ../brain-trails-app   # copy the prototype games
npm run parity -- ../brain-trails-app   # is the site in step with the phone app? (docs/APP-PARITY.md; never in CI)
npm run api:types                       # regenerate src/lib/api-types.ts from the backend's OpenAPI
npm run e2e                              # Playwright; needs the local backend (docs/E2E.md)
```

## Conventions

- English everywhere in the source: code, comments, JSDoc, commits, key names. UI copy
  is never written inline: it is a key in `messages/en.json`, read through next-intl,
  and gets its Italian in `messages/it.json` in the same change (the parity test fails
  otherwise). Italian voice: informal "tu", sentence case, the glossary the existing
  file already follows (recording = registrazione, trail = sentiero, headband = fascia).
- JSDoc on exported functions/components explaining the why and the contract.
- Unit tests for `src/lib`, the BFF routes and middleware (security boundary);
  pages/components get e2e tests (Playwright, `e2e/`).
- New backend paths must be added to the BFF allow-list deliberately.
- Files never pass through the BFF (Vercel 4.5 MB cap): presigned direct-to-S3.
- Keep `@emnapi/*` exact devDependencies (Linux `npm ci` needs them).
- Conventional Commits; PR title becomes the squash commit.

## Signing in, staying signed in, a forgotten password (backend V6-0011)

`src/lib/session.ts` is the one place that writes the two cookies: `bt_token` (access,
about two hours) and `bt_refresh`, there only with "Keep me signed in" (on by default at
`/login` and `/join`). `src/middleware.ts` renews before a page, the BFF proxy before a call
or once after a 401 `unauthorized`; only `refresh_invalid` signs out, and trouble in the
renewal answers 503 `network`, never a 401. `docs/ARCHITECTURE.md` has the whole of it.
An address read from the URL and then followed (`/login?from=`) goes through `safePath`
(`src/lib/safePath.ts`): a page of this site, or it is not followed.
`/download` hands over the Android app to whoever has its password (`src/lib/download.ts`;
a new version: `node scripts/protect-download.mjs protect <apk> android`). `/forgot` asks for the link and `/reset?token=...` is what the email opens, on any phone and
for whoever uses the app too: the token moves from the address to the tab's
`sessionStorage` (`src/lib/linkToken.ts`, shared with `/join`), and the page is sent with
`Referrer-Policy: no-referrer`. Nothing on it may ask another site for anything.

## The remote console (backend plan V4, sprint T5)

Behind `console_remote` + `live`. `src/app/(app)/live/[session]` is a carer's console
for a run elsewhere, `src/app/(app)/live/wait/[assignment]` the waiting room before it;
`src/components/run/useRemoteRun.ts` is the patient's half inside `RunProtocol`;
`src/lib/live/` holds the socket (straight to `GET /config` `live_url`, never through
the BFF; a fresh ticket per (re)connect, backoff), the producer (chunks with the device
counter, plan, state, markers, block results, quality; re-sends after the room's
`last_seq`), and the observer's room (`applyFrame`, a pure reducer feeding T1's panels
through `useLiveRoom`). One carer holds the commands; a holder takes them back after a
reconnect. The protocol is the backend's `docs/api/live-protocol.md`.

## The therapy edition (backend plan V4, sprint T6)

Behind `therapy` (practices): the pages of a clinic are "The clinic's area", below;
`src/components/therapy/` holds its home (`ClinicHome` on `/home`: sessions to read, by
patient, and who needs an answer) and `SessionInWords` on a recording. The patient's Today shows `AfterSession` (the map before
and after - behind `client_summary`, off) and, when shared in full,
`/today/results/[recording]`. `PatientMessages` is the carer's side of the thread and
`MessageSettingsCard` (on `/people`) the clinic's switch and its days to answer. `src/lib/therapy.ts` reads the backend's measures; labels are
`therapy.metrics.*` and `therapy.families.*`.

## The console (backend plan OPS, sprint O1)

`console/` is a second Next.js app, an npm workspace of this repo, with its own Vercel
project (root directory `console/`): the shell (launcher, side rail, widget strip), its
BFF (`/api/session`, `/api/ops` to bt-ops, `/api/product` to the API), one directory
per app under `console/apps/<slug>/` (Work log, Health, Beta testers, Moderation, Statistics,
Documents, Pipeline lab, EEG archive; Overview deprecated)
and its strings under `console.*` in `console/messages/` (plus `admin.*`, the keys of the
pages moved from the user app's `/admin` in O2). Product actions go through
`@console/lib/product` and the BFF's `/api/product` allow-list. It imports the product's tokens, `ui` primitives
and `common` messages from `../src`. Apps that read product data set `followsEnv` and get the
dev/beta/prod switch in their header (backend OPS-0005; `console/src/components/env.tsx`,
`?env=`, `X-Ops-Env`); product actions stay on the home environment. Documents holds the
team's reports and drafts; its access tokens (`btc_...`) reach `/api/ops/documents` only.
See `console/README.md`.

## Working method (backend decision 0013, v2 since 2026-09-24)

1. Branch from `beta` and open the PR **to `beta`**. `ci` runs on it.
2. `integrate` rebuilds `dev` as `beta` + every open, non-draft PR to `beta` (oldest
   first) and pushes it; Vercel deploys dev from that push. Each PR gets an
   `integration` status: in dev, or left out because it conflicts with an older one.
3. PRs to `beta` are merged **after the pre-merge review** (backend 0013, amendment
   2026-10-20): the coordinating session reviews the diff and checks the PR on dev, sets
   a green `review` commit status on the PR's head, asks Alessio in the chat, and merges
   with `gh pr merge <n> --merge` (merge commit only) **only after his explicit word
   naming the PR**, e.g. "unisci #157" (backend 0013, amendment 2026-11-10; a generic
   "ok" is not consent). Alessio may merge reviewed PRs too. A commit pushed after the
   review drops the status. Vercel deploys beta on the merge.
4. `beta -> main`: the promotion, opened by Alessio or, when he asks, by the coordinating
   session, and merged **with a merge commit, never a squash**, once its checks are green
   and Alessio's latest message asks for it by number (backend 0013, amendments
   2026-11-01 and 2026-11-10). Vercel deploys production on the merge.
5. `vercel.json` deploys only `dev`, `beta` and `main` - no preview per PR: what a PR
   looks like next to the others is dev.
6. `dev` belongs to `integrate`: never push to it, never merge into it. Claude merges
   into `main` only the `beta -> main` promotion, merges into `beta` only a reviewed head
   as a merge commit, merges into either only when Alessio's latest message names the PR
   and asks for the merge (the guard reads it from the transcript), and nobody merges on
   a red or running `ci`.
   `.claude/hooks/guard-git.py` enforces this in Claude Code sessions (it is a copy of
   the backend's - change both); `merge-watch` flags anyone else; the repository's
   rulesets protect `dev`, `beta` and `main` server-side (this repo is public).

## Session-start ritual (for Claude)

Read the wiki `index.md`; `git fetch && git status`; open PRs to `beta` and the last
`integrate` run (what is in dev, what was left out);
`export GH_TOKEN=$(gh auth token --user anonymous2532)`.

## Organisations (backend V4 sprint T2)

Behind the flag `workspaces_multi`. `src/lib/workspace.ts` keeps the current workspace
(the choice made in this browser, localStorage `bt-workspace`; with none, the clinic of
whoever holds a seat, else the personal one: `pickCurrent`)
and its edition (`useEdition`: kind -> personal / therapy / research), which picks the
rail in `AppShell.sectionsFor`. `src/components/WorkspaceSwitcher.tsx` is the switcher;
the pages are `/organisations/new` (request), `/people` (seats, invitations), `/join`
(an invitation link, public) and `/admin/organisations` (the approval queue;
`/admin/plans` is the same for whoever asks for Pro or Premium, flag `tier_requests`; `/admin/people`
is everybody who signed up, below). The
code map's `workspace.ts` row predates them; fold this section into it when the table is next
reformatted.

## Patients, assignments and the client shell (backend V4 sprint T3)

Behind `workspaces_multi` (subjects) and `assignments` (assignments, invitations).
`/patients` and `/patients/[id]` are one page for both editions: "Patients" in a clinic,
"Participants" in a laboratory (`subjectWords`, `src/lib/subjects.ts`); a roster row
(`readable: false`) shows code, carers and dates only. `AssignDialog` assigns from a
subject's page or a protocol's; `SubjectPicker` is the run's and the console's "who is
being recorded?". The run itself is `src/components/run/RunProtocol.tsx`, shared by
`/protocols/[id]/run` and Today's `/today/run/[assignment]` (`client`: no scores, no
recording link). `/join` lists what the clinic will see and opens a subject's invitation
into a client account (`POST /invitations/register`, with the version of the list that
was read); it stands in the `(door)` route group, in the glass look.

## Whoever trains (backend plan V6, sprints 3 and 4)

A patient and a person on their own use the same screens, in the glass look:
`/today`, `/path`, `/exercises`, `/progress`, `/account` (Me and its pages), plus
`/notices`, `/messages` and `/welcome`. `src/lib/surface.ts` decides, in one place, who gets them
(`surfaceOf`), how a page is framed (`frameOf`) and where an address leads instead
(`detour`); `components/shell/places.ts` which places exist for an account - one it does
not have is absent, never greyed. Whoever both trains and holds a seat gets `OrgSwitch`,
starts at the desk (a first sign-in included), and is taken to work by a page of the desk
opened from their own room (`deskFor`): the person's welcome, which a first Today leads
to, is met the first time they enter their own room and never on the way to the clinic.
`/my` is gone: `src/lib/moved.ts` redirects each old address, because emails hold them.

- **Today** (`src/lib/today.ts`, pure): one session, one goal. With a program the coins
  are that program's session; without, the trail's three games. Arranged as the phone
  app's (`docs/DESIGN.md`, "Today"): the date and the greeting with the bell, whoever
  comes along standing on the land beside a speech balloon (`Saying`), and the day's
  session as one card that is the button (`components/today/SessionCard`), which also
  stands at the head of the path. There is no separate start button; the headband is a
  row at the card's foot (`Band`), and on a phone the page shares its spare height
  between its parts (`spread`). What the clinic assigned is a row each under the week
  (`Assigned`), with the rest on a sheet. Today, the path and "how it is going" are
  read whole on a phone (375 x 812): room is found in the spacing (`.g-fit`), never in
  the text's sizes (`docs/DESIGN.md`, "Today").
- **The bell** (`Bell`, `/notices`, `components/notices/Notices.tsx`): the clinic's
  message while it is news, the monthly round when it is ready, the ways to the messages
  and to the reminders' settings. Today tells the bell whether there is something
  (`news`), and hands its `Page` the plan it already has: never mount, inside Today's
  page, another observer of the plan's or the program's query. Today is taken away
  while those are asked, a query that failed is asked again by each new observer, and
  the page then reloads for ever (the phone app met exactly this).
- **What a character tells about the app** (`src/lib/about.ts`, twin of the phone app's;
  `app.about.*`): every other day, the same all day, Today's balloon carries one of
  these instead of the character's greeting; nobody is told about a plan they are on, a
  clinic's patient about no plan.
- **Text and light** (`/account/look`, `src/lib/look.ts`, `src/lib/scene.ts`): the text
  size, and the light as the moment of the day: By the hour, Day, Sunset, Night
  (`bt-light`; a choice kept before as `bt-theme` still holds).
- **A session** (`TodaySession`, `TrailSession`): a moment before, between and after the
  games (`components/moments/`), each ended by the person, nothing inside a game. With
  the headband, a block whose condition is `measurement` is one round (`singleRound`),
  and losing the headband never ends the session (`headband_lost` at finish). The
  capture is `useCapture` (`src/lib/muse/`), shared with `RunProtocol`; `BandMoment` puts
  it on with one instruction at a time (`HeadbandFit`), a rest without contact is done
  once more (`src/lib/restContact.ts`; `repeated: true` on its `block_end`), and Today
  offers it only where a headband can be reached (`useHeadbandHere`).
- **Progress**: three states told in words, and the positive picture of the person's
  own practice (backend decision V6-0007; twin of the phone app's): the month's days
  played as stamps, each game's highest level as a small ladder that never steps down,
  and "Stronger than the average for your age" only where `stronger_for_age` is `true`
  (`src/lib/progressShapes.ts`, the same file as the app's `shapes.ts`;
  `components/progress/Picture.tsx`). Nothing negative is ever drawn, what is not said
  has nothing in its place, and a backend without `picture` leaves the words alone
  (`consumerWords.test.ts` covers all of these namespaces, and this page's own words).
- **Voices**: `src/lib/voices.ts` lists the recorded files; with none, `Listen` draws
  nothing. No speech synthesis.
- **Context questions**: built-in options are drawn by key
  (`components/context/ContextDrawing`), and at home only the items marked `home` are asked.
- **Why trails** (`/account/trails`, a row in Me for everybody, a patient included): six
  cards read one at a time on how the brain's pathways are like mountain trails, each with
  its picture (`components/trails/TrailArt`), on a page without the bar of places so that
  a card fits a phone. A session's pauses carry one sentence from the trail (`TrailNote`,
  through `Moment`'s `extra`): between two games and at the end, in `TodaySession` and
  `TrailSession`, never in a game, the questions, the headband's moments or a rest.
  The pause after the rests, before the first game, has one too.
  `src/lib/trailNotes.ts` picks it from the day and the pause; the closing one is the
  end's only, and so is the way to the page (a link there would leave a running session).
  The pictures' shapes are data in `components/trails/art.ts`, the same file as the phone
  app's (`brain-trails-app/src/components/trails/art.ts`): change it in both. The words
  are `app.trails.*` and promise nothing about health (`consumerWords.test.ts`).
- **The story** (`src/story/`, `src/lib/story.ts`, `components/story/`): the path of whoever
  has a program. The phone app is the source (its `docs/STORY.md`): `src/story/*.ts` and
  `frank.*.json` are its files, their tests its tests as vitest runs them, and
  `public/art/story/` its drawings, brought by `npm run story -- ../brain-trails-app` and
  never edited here. It is written once and told by whoever the person follows
  (`tell.ts`): the companion and Frank change places in the words, on the map
  (`placesFor`) and in the drawings (`public/art/story/<who>/`); the house the opening
  shows is the place every story starts from (`story.home`). `useStory()` is the one
  place that feeds the rules: every finished program session, read to the list's last
  page (`api.page`); nothing is stored but "the opening was read" (`bt-story-opened`).
  Free, and sessions that cannot be read, keep the screens from before it. `StoryPath`
  shows the map and the notebook (a switch on a phone, side by side on a wide window);
  the pages under `/path/` are the diary (its notebooks, one open, a page read again; all
  paper on a desk, `components/story/Paper.tsx`), a game still being built, the opening. `TodaySession` takes the walk once (`walkOf`) and tells it: the
  reason of each game, the page's colour a part a game, the closing screens (`StoryEnd`).
  A drawing is an `<img>` of its own; what changes in one is a style sheet added to its
  text (`components/story/art.ts`). The valley's map alone is written into the page:
  `useMapView` moves the SVG's `viewBox`, so it is sharp at every size, and never keeps a
  plain wheel from the page.
- **The person's notes** beside the story's pages (`src/lib/storyNotes.ts`, a copy of the
  app's; `components/story/NoteBox.tsx`; backend V6-0014, flag `story_notes`): kept on the
  device under the account's id until sent (`useDeliveries`), forgotten at sign-out, shown
  to nobody else. Nothing of them on a carer's or an admin's page.
- **Prototype games** (`src/prototypes/`, `public/prototypes/`, `npm run prototypes`): a
  game of the first notebook still to be made may have a stand-in. Its card
  (`components/story/Building.tsx`, in a session and behind its tile) then says "First
  try-out" and offers "Try it"; it is a page of this site's own in the same sandboxed
  frame as a published game (`ExerciseTask`), and nothing played in it is asked of the
  catalogue, kept as a round or a level, or written on a session's timeline.
- **The first opening** (`/welcome`, `src/lib/welcome.ts`): the group, the six cards of
  "Why trails" (`components/trails/TrailCards`, the same cards as under Me), a trial where
  there is one (never to a clinic's patient), and last of all who comes along. Whoever
  just made an account in this browser meets it at their first sign-in (`expectWelcome`).
- **The backpack** (`src/lib/streak.ts`, `components/pack/`, `/progress/backpack`): from
  `picture.pack` of `GET /me/progress`, beside Today's bell, on "How it is going" and on
  its page; nothing without it. `streak.ts` and `pack/shapes.ts` are the app's files.
- **Your statistics** (`src/lib/statistics.ts`, `components/statistics/`,
  `/account/statistics`, `/account/sessions/[id]`): the one place with numbers about the
  person, Pro and above. The ways in follow the backend's answer (`useStatisticsDoor`):
  Free is told it comes with Pro, a 404 shows nothing. A comparison is said only when it
  is good news or no news.
- **A level that moved** (`today.slots[].moved`, `components/today/useMoved.ts`): one kind
  line under the day's games; nothing when none did.
- **Your plan** (`/account/plan`, `src/lib/billing.ts`; backend V6-0006, flag `billing`): the
  three plans in words, the trial, and, where the backend says `can_buy` for `web`, a
  price under each plan above one's own and its purchase on Stripe's page: the browser
  leaves for it and comes back to `/account/plan?outcome=…`, where the plan is asked
  again until the payment shows. With a subscription, one button opens Stripe's page to
  change or end it. The BFF lets through `billing/plans`, `billing/checkout` and
  `billing/portal` only. Twin of the phone app's `PlanScreen`.
- **The games' tiles** say where the person stands (`standingOf`: "Level 3", or "New").
- **Your sessions** (`/account/sessions`): one entry per calendar day played, from the
  sessions (finished, or left early after a game) and the rounds kept for the person
  (`sessionDays` in `src/lib/sessionHistory.ts`): a panel for each day with the games as
  coins, a row for each session by its hour where the statistics are open, and a clinic's
  patient's shared result. No measure and no level.
- **The way back** (`components/me/WayBack.tsx`): a button that goes where the person came
  from, and to its `href` for whoever arrived by a link (`src/lib/appHistory.ts`). In a
  game and in a session under way the browser's own Back is held (`src/lib/heldBack.ts`):
  in a game it opens the pause, elsewhere it does nothing. In a test, mock
  `next/navigation` and use `leadsTo` (`src/test/leads.ts`).
- **A round or a level that could not be sent** waits on the device
  (`src/lib/exercises/keep.ts`, `src/lib/roundOutbox.ts`) and goes when the room opens, is
  looked at again or is back online; signing out forgets it. It is kept with its account's
  id, as a session's ending is (`src/lib/sessionOutbox.ts`), and sent for that one only
  (`accountHere`, `src/lib/whose.ts`): sign somebody in with `signIn` and read `auth/me`
  with `readMe` or `learnAccount`, which keep whose browser this is. A page that breaks is
  `src/app/(app)/error.tsx`, and is reported without names (`src/lib/clientErrors.ts`).

## The clinic's area (backend plan V6, sprints 5 and 8)

`src/components/clinic/`, inside `ClinicShell` (`data-skin="clinic"`: light, dense, prints
on A4 in grey). Words that judge are refused by `src/i18n/clinicWords.test.ts`, and nobody
is ever put beside other people here (gap L23): `CompareView` drops the average person.

- `Roster` (order and filters in `src/lib/roster.ts`, from the backend's `needs`).
- `PatientPage`, in parts by `?tab=`: overview (program, adherence, what was accepted),
  sessions (`MeasureChart`: a line breaks where the level or the series changes, and a
  missing value says why; a game played outside a session is a diamond), the map
  (`PatientMap`), rest and games together
  (`Associations`, behind `statistical_report`), `Reports`, messages, the person's file.
  Measures and their words: `src/lib/measures.ts`, which keeps six of the rest readings.
  The clinic sees every game the person finished (backend `fix/v6-clinic-sees-play`):
  the overview has "How often they play" (per game: level now, last played, rounds in
  sessions and on their own), the sessions' tab lists the games played alone under the
  sessions, and a session stopped before its end keeps the games finished in it.
- `Reports`: asked for, waited for gently, each file fetched on the tap (its link lasts
  five minutes), corrected by a newer one or withdrawn with a reason. In Italian it is
  "rapporto statistico", never "referto".

### Everybody who signed up (backend V6-0013)

Behind `people_overview`, admins only: `/admin/people` (`src/components/people/PeopleList`)
and `/admin/people/[id]` (`PersonPage`), rules in `src/lib/people.ts`. The person's page is
made of the clinic's components: they take an id and ask `useResultsSource()`
(`src/lib/resultsSource.tsx`) where to read it, `subjects/{id}` for a carer and
`admin/people/{id}` inside `ADMIN_SOURCE`. What opens a recording (its signal, its notes)
is not there for an admin: guard it with `recordings` in a component both use. Reading
only, and nothing for `open: false` (a clinic's patient). An `/admin` address sends whoever
is not an admin to their own first page (`detour` in `src/lib/surface.ts`).

### The admin's numbers

The admin's first page (`/admin`) opens with `components/admin/Numbers`: `GET
/admin/numbers` for 7, 30 or 90 days (`src/lib/adminNumbers.ts`), counts only and never a
name, with no flag; a 404 (an older backend) is a sentence, not an error. Downloads are
compared with the days before only once they were counted all through them. `/download`
tells `POST /app-downloads` the version once the file is saved (`countDownload`), without
the sign-in cookie, and never shows or waits for it.

## Neurofeedback (backend V4-0009, sprint T5b)

Behind the flag `neurofeedback` (dev and beta; never prod clinics, by the backend's code).
The kind is `src/components/protocol/kinds/NeurofeedbackTask.tsx`; everything it computes
is in `src/lib/neurofeedback/` (pure): `spectrum.ts` (FFT, bands), `engine.ts` (value,
artefact gate, smoothing, baseline threshold, nudges; clocked by the device sample index),
`picture.ts` (the level and the luminance limit, H4), `panel.ts` (the console's fold of
the `nf_*` events), `landscape.ts` (`signal: landscape_region`, V4-0010: the reward is
`targets.reward` - navigation, the default for new targets, closeness, direction
`cos(step, K (a - X))` or a blend - on the mean of the last four windows; `nf_update`
records `reward`, `closeness` and `cos`), `navigation.ts` (the navigation potential: `Phi` =
cheapest way to the targets where a hole not the target's costs `1 + lambda * depth`,
reward `cos(step, -grad Phi)`; its Python twin is pinned by `schemas/navigation-golden.json`). It is the
only kind that gets `TaskContext.signal` (the live EEG) and `TaskContext.adjustments`
(`nudge_threshold`). In Play the packets come from `useMuse`'s
`eegFeed`; with the console they cross the channel (`eeg` messages, `eegFeedFrom`).
`schemas/neurofeedback-golden.json` is written by `engine.test.ts` (`npm run schemas`) and
pins the backend's Python twin (`make schemas-sync` copies it).

## The landscape twice, and Frank's moment (backend plan V6, sprint 7)

- **The carer's map** (`technical_map`, on `/patients/[id]`): `src/components/clinic/`.
  `PatientMap` asks for the flag of the patient's own workspace and falls back to the old
  landscape; `TechnicalMap` is the sheet (one layer, contours at round values, hatching
  where there are too few windows, a caption that is always there, two periods on one
  scale). The numbers are in `src/lib/contours.ts` and `technicalMap.ts` (pure), the inks
  in `mapInk.ts`: no red against green, and it survives a grey printer.
- **The person's island** (`island`, on `/island`, alone or as a patient):
  `src/components/island/`. The ways in, on Me and on `/progress`, are there only when
  `useIslandDoor` knows it is (`GET /landscape/status`); Today has a shortcut beside the
  week for whoever may have one, drawn yet or not (`useIslandShortcut`). The island is
  the picture of its 3D model where the backend rendered this drawing of the map
  (`picture` of `GET /landscape/island`, V6-0009: `IslandModel`, with the chosen place's
  flag stood on it by the camera's numbers, `src/lib/islandPicture.ts`, the phone app's
  file). Without one, or when its link does not answer, `src/lib/island.ts` turns the
  answer into ground, trees, water and mist, always the same for the same data;
  `scene.ts` draws it with `three`, imported only there and only on this page;
  `FlatIsland` is what a browser without WebGL gets. "New" is told against what this
  device saw last (`bt:island:seen:`).
- **The trail to the flag** (`neurofeedback` and `live`, never a clinic's patient):
  neurofeedback as a walk, twin of the phone app's (its `docs/NEUROFEEDBACK.md`;
  `docs/APP-PARITY.md`, "The trail to the flag"). After the last game of a session with
  the headband `TodaySession` offers it (`useHikeOffer`: the app's `hikeOffered` on this
  site's doors) and mounts `components/hike/HikeMoment`: the offer, the notice the first
  time, then the stage. The person's island is the picture of its 3D model when there is
  one (flat otherwise), a flag stands on `presets.performance` (else `focus`), and the
  companion walks the set trail: their place is the neural hike progress, clipped to
  0..1, never faster than a sixth of the luminance limit. `src/lib/hike/`, the position
  room and the scene's shapes are the app's files (`npm run twins`); the block is no
  step of the plan and writes between the steps as `kind: "moment"`, before the
  session's end. Its tests run on the app's test world (`src/bench/`, tests only).
- **The moment with Frank** (`moment` and `neurofeedback`): `src/lib/neurofeedback/moment.ts`
  decides (pure, replayed on the recorded fixture), `src/components/moment/` is the hook
  and the screens; `TodaySession` mounts it between two games, writing through
  `RunLog.between` (what belongs to no step). `/admin/gallery` plays it on an invented
  signal.
- `src/lib/landscape.fixture.ts` invents a person with any number of sessions and answers
  as the API does. `src/i18n/landscapeWords.test.ts` holds the words none of the three
  may use.

## In step with the phone app

The same person uses this site and the phone app (`brain-trails-app`), so a screen of
the person's room says and does the same in both. `docs/APP-PARITY.md` says what is
shared and how; `npm run parity -- ../brain-trails-app` compares the two checkouts
(copies, drawings, prototypes, twin modules, words, screens) and fails on drift. The
tables are `scripts/app-copies.mjs` and `scripts/app-parity.json`, which also records the
app's commit the copies were made from. A change to a shared screen is made in both
repositories, or written down there as different on purpose.
