# Changelog

## Unreleased

- An Android app beside the iOS one. `android/` is the same shell as `ios/`: a web
  view on the deployment with the Bluetooth bridge, since an installed app's web view
  has no Web Bluetooth (Chrome on Android still needs nothing installed). The manifest
  asks for "nearby devices" only on Android 12 and later (`neverForLocation`, with
  `androidNeverForLocation` in `nativeBluetooth.ts`), keeps the session out of device
  backups, and carries the iOS icon. `npm run android:sync` / `android:open` /
  `android:apk`; the `android` workflow builds a debug APK when the shell changes or
  on request. Building, permissions and signing: `docs/ANDROID_SHELL.md`.
- **The headband goes with every session, as many times as one likes**: once today, or the
  week, is done, "With the headband" stands under "One more session", for whoever may use
  it. The phone app does the same.
- **The page coloured today opens from Today**, by its drawing or by "Open today's page".
  The phone app does the same.
- **The day's session goes on from where it was interrupted**, for the rest of the day and
  on the same device: Today says "Carry on", the games already played stand as done, and
  finishing the others finishes the day. A game left half way is played again from its
  start. Stopping after the last game's round is finishing. The phone app does the same.
- **The Android app on `/download` is 0.5.6** (it was 0.5.1), with the same password.
- **The admin's first page opens with the numbers**: the app's downloads, sign-ups, people
  active, sessions and games over the last 7, 30 or 90 days, against as many days before;
  sign-ups, downloads and people active a day as bars (and as a table); downloads by
  version, the most played games, people by plan. Counts only, administrators' own
  sessions left out. A backend without them yet (`GET /admin/numbers`) is said to be so.
- **A copy of the Android app that was saved is counted** (`POST /app-downloads`): its
  version and nothing about who, sent without the sign-in cookie, and never shown or
  waited for.
- **The day's games are the page's**, as in the phone app 0.5.3: on a page of the story
  whose own game is still a first try-out, that game is the first coin on Today, is
  explained first under "Why these tasks", and once tried stands first in the session too.
- **A first try-out opens with its page**, like every other game: before it stands in
  outline, and the end of the session that reaches its page names it. What today's session
  asks for is never shown closed.
- **Six new coins**, one for each try-out, on Today, among the games and on its own page.
- **The games' cards are all of one size**, in the order the story opens them, the coins on
  one line and the badges on another; a closed one says "From page 8".
- **The diary of the companion's life is a place of its own**, as in the phone app 0.5.2:
  notebooks with their covers on a desk, ruled pages held by rings, the drawing taped on,
  and the page before and after. On a wide window the companion's page and the person's
  stand side by side. Each notebook has its address (`/path/notebook/[number]`).
- **A note of one's own** (flag `story_notes`) under "And you?", at the end of a session
  and in the diary. Only the person reads it. It is kept on the device until it can be
  sent, saved when the field is left, and taken away by emptying it.
- **The valley's map can be looked at closely**: buttons, drag, pinch, Ctrl or Cmd with the
  wheel, the arrows and + and -. It is drawn as shapes at every size, so it stays sharp,
  and it never holds the page. The first time it says what it is; after that, from the
  line under it.
- **A way back and a way to Today everywhere**, also while a page loads, when it cannot be
  read, and before a session has begun. A rest can be stopped. The welcome can be skipped
  as a whole.
- **The page before a game says it is the instructions**, with the game's name and area
  under it, and its start button is outlined.
- **Every password can be shown while it is typed**: registration, invitation, the way in
  for who waits, the second factor and the account's deletion, as at the sign-in.
- **Everybody who signed up, for an admin** (flag `people_overview`): `/admin/people` lists
  who is playing and who has a brain landscape, with a search, filters and an order;
  `/admin/people/[id]` is one person as a clinic sees its patient - story, program, sessions,
  games with their levels, the landscape with its trails. Reading only. A clinic's patient
  is counted, and their results stay their clinic's.
- **Fixed**: whoever is not an admin and opens an `/admin` address is taken to their own
  first page, instead of an empty frame.
- **An admin gives Pro or Premium by email** on `/admin/plans`, with no request and no end
  date; also to whoever is on the 30-day trial. The one just given can be taken back.
- **Pro and Premium are asked for** where the backend says so (flag `tier_requests`, beta): a
  button under each plan above one's own on _Your plan_. An admin answers on
  `/admin/plans`, and the admin page shows how many wait. The 30-day trial is not offered
  there.
- **The Android app is downloaded here**: "Get the Android app" on the entry screen and at
  the sign-in leads to `/download`, which asks for the password we give testers. The file
  is published encrypted (`scripts/protect-download.mjs`), because this repository is public.
- **A sign-in that lasts.** "Keep me signed in", on by default at the sign-in page and at
  an invitation: the server renews the sign-in by itself, and only the backend saying it is
  over asks for the password again. A failing network signs nobody out.
- **Fixed**: rounds and sessions not sent yet stay their player's. When a sign-in ran out
  and somebody else signed in on the same browser, they used to be sent as the new
  person's; now they wait for whoever played them.
- **Fixed**: after a sign-in, only a page of this site is opened (`src/lib/safePath.ts`). A
  link to the sign-in page could name another site's address to go on to.
- **A forgotten password**: a line at the sign-in page, `/forgot` to ask for the link and
  `/reset`, the page the email opens, for the website and for the phone app alike. Whom to
  call is said there and at the registration too, where the deployment gives somebody.
- The person's room behaves as the phone app does, screen by screen (`docs/APP-PARITY.md`,
  "Screen by screen"). The way back goes where one came from; the browser's Back opens a
  game's pause instead of losing the round, and does not break a session. "Your sessions"
  is a panel for each day with the games as coins. Reminders have the time in large, with
  Earlier and Later. A game stands at the level the server keeps, up to seven. A round
  that could not be sent goes later, and a page that breaks says so in its place. On a
  game's page its figure is drawn whole, and the lunch, whose bar empties, no longer says
  there is no clock.
- The person's room wears the Lumentis palette, as the phone app does (`docs/DESIGN.md`,
  "The palette"; the values are the phone app's `docs/PALETTE.md`). The logo's blues are
  what is read and pressed, its orange is "here" and "yours", cream is the paper. There
  is **no red** any more: a problem is told by an amber mark and its words in ink,
  something new by an amber dot, and a test holds the palette to it. **One landscape**
  stands behind every screen and changes with the hour, three times a day: morning and
  day, a soft sunset, the night. No page has a sky of its own. In "Text and light" the
  light is now By the hour, Day, Sunset or Night; whoever had chosen Day or Evening
  keeps the day or the night. The only thing drawn on the hills is a small flag on the
  highest one. **One typeface** in the person's room and on the entry screens, Atkinson
  Hyperlegible Next in two weights and four sizes: a title is larger and bold, no longer
  a serif. The clinic's desk and the admin's pages are as they were.
- **Today** is rebuilt as in the phone app: the date and the greeting at the top with a
  bell at the right, whoever comes along standing on the land beside a real speech
  balloon, and the day's session as one card that starts it when pressed (the separate
  start button is gone); the week under it. The same card stands at the head of the
  path. Behind the bell, **Notifications** (`/notices`): the clinic's message while it
  is news, the monthly round when it is ready, and the ways to the messages and to the
  reminders' settings. Every other day the balloon tells something about the app itself
  (why trails, what the headband hears, what a plan adds), never about a plan the
  person is already on, and never about a plan to a clinic's patient.
- The path's stages are rows in one panel, the six games stand two across on the room's
  paper (each coin is the only thing in its game's colour), and the areas of "how it is
  going" are rows in one panel with the monthly round's two buttons side by side, so
  that these pages are read on a phone without scrolling at the usual text size.
- "Why trails" (`/account/trails`, from a row in Me): six cards, read one at a time, on
  how the brain's pathways are like mountain trails - clear where they are walked, closed
  by brambles where nobody passes, kept open by a little practice often - each with its
  own picture, and a last one on what is known and what is still being studied. A
  sentence from the trail is said in a session's pauses, between two games and at its
  end. "Your sessions" now lists every day played: a session left early after a game and
  a game played on its own are days too.
- The app was rebuilt in two rooms (backend ADR V6-0005). The person who trains has the
  glass look and its places whatever their tier; a clinic at work has the desk
  (`DeskShell`, the design's clinic boards: warm paper, one quiet column with its day, its
  patients and its people, four numbers above the list). The rail of the first product is
  gone, and every page it led to is retired (`src/lib/retired.ts`): protocols and their
  builder, media, recordings, neurometrics, the old neurofeedback and landscape pages, the
  remote console, learning, school, the transfer import. Their code stays; the middleware
  sends each address to the first page and no screen links to them. A laboratory and a
  school can no longer be chosen or asked for. The entry screen, sign-in, registration and
  the privacy note stand on the app's landscape, and the admin's pages on the desk.
- One set of type for the whole app (`docs/DESIGN.md`, "Type"): Source Serif 4 for
  titles and Atkinson Hyperlegible Next for everything read or pressed, in the person's
  room, at the clinic's desk, on the entry screens and on the admin's pages. Manrope and
  the system face are gone; a code is set in Atkinson Hyperlegible Mono. Each room has
  its weights (two for the person, three at the desk) and the desk has nothing under
  13 px. The landscape no longer carries the dotted trail: it ran behind panels and
  beside words, where a dot reads as part of a letter.

- The app speaks Italian, all of it (backend ADR V3-0018). The language follows the
  browser on a first visit and can be switched between English and Italiano from the
  account page and from the footer of the entry screens; it applies at once, without a
  reload, and is kept on that browser (`bt-locale` cookie) and on the account
  (`PUT /auth/me/locale`), so it follows the person and their emails. Every string is a
  key in the catalogue, in both languages - the staff app and the privacy note included
  (about 1,150 new keys beside the 420 that existed) - and so is the content of the
  official protocols: titles, descriptions, block names and the instructions of a run
  are resolved by protocol and block where they are shown, while the stored trees, the
  posted plan and the event labels stay as they were. Only what a person creates by
  hand is shown as stored. A test holds the two catalogues to the same keys, arguments
  and tags and formats every message; another holds the official templates to their
  keys; the inline-text lint covers the whole app. Dates follow the chosen language in
  the browser's regional form (`useFormatLocale`). Field errors on the entry forms are
  authored sentences instead of zod's generated ones.

- The trail picture is readable again. It is framed on the path instead of on the
  whole Ball Mapper layout, which is three times wider than any trail drawn on it -
  the trail used to occupy under a third of the picture, and the bulk of its windows
  under a tenth. A long session is now summarised in time rather than drawn window by
  window: each sample is the mean of the windows it stands for, so a 40-minute
  recording is a path you can follow instead of a ball of yarn, and no window is
  dropped. The ground keeps only the regions the path passed through and carries one
  opacity for the whole of it, so regions union instead of stacking into grey fog.
  The same framing fix applies to the review trail and the list thumbnails.

- A new mark: the entry screen's two ribbons folded into one soft disc of light,
  the warm half and the cool half held apart by an S-shaped trail that runs off
  both ends. It replaces the trefoil knot, and with it the last blue in the
  product. It is the icon in the rail, the tab icon and the iOS app icon, and it
  also sits above the name on the entry screen and beside it in the auth header.

- The mark carries no ground of its own: both halves fade to transparent and the
  trail between them is a gap, so it takes the colour of the page behind it -
  white in the light appearance, black in the dark one. The tab icon, which has no
  page to take, switches its tile on `prefers-color-scheme` instead.

- Record page: the device card's buttons wrap instead of overflowing. With the
  simulator buttons shown (outside production) the row was wider than the card, which
  clips its content, so "Simulated" was partly hidden and, with wider fonts, could not
  be clicked at all - which is how the first CI end-to-end run failed.

- Foundations for plan V3 (sprint S13), nothing visible changes: API types generated
  from the backend's OpenAPI (`npm run api:types`, `src/lib/api-types.ts`); the API
  client and the BFF gain `PUT`, `PATCH` and `If-Match`/`ETag`, and the BFF allows
  `config`; `useFeature()` reads the backend's feature flags; next-intl with English
  as the only locale, API errors rendered from their code through `errors.*` keys, and
  a lint rule against inline strings on the V3 surfaces; a run-timing probe
  (`?probe=1`, never in prod); Playwright end-to-end tests with the simulated headband,
  locally and in CI once the `E2E_BACKEND_TOKEN` secret exists (`docs/E2E.md`).

- Record page on Bluefy (iPhone/iPad): pairing stopped at "choose a headband".
  The Muse service is now given as its full 128-bit UUID instead of the 16-bit
  number Chrome accepts, and a browser that refuses the list of chooser filters
  is asked again with the name filter alone.
- Bluetooth on iPhone and iPad. No browser there can use Bluetooth (WebKit has no
  Web Bluetooth), so the site now also runs inside a native shell
  (`capacitor.config.ts`, `ios/`): a web view on the same deployment with a
  CoreBluetooth bridge. `src/lib/muse/nativeBluetooth.ts` presents that bridge as
  the `Bluetooth` object the existing driver takes, so the decoders, the clock and
  the raw capture are shared; `bluetoothTransport()` reports `web`, `native` or
  none, and the plugin is only downloaded inside the shell. In Safari on iOS the
  record page now says why it cannot connect and where to go instead of naming
  "Chrome on a computer". Building and signing: `docs/IOS_SHELL.md`.
- Record page: nothing the headband sends is lost any more (backend decision
  V2-0006). Every Bluetooth notification and command is kept byte for byte in a
  raw capture (`src/lib/muse/capture.ts`) and uploaded as a third file,
  `ble.bin.gz`, next to the session and its extras; it starts with the handshake
  replies seen since connection. This keeps what no decoder reads yet: the
  Athena's optics stream (PPG and fNIRS), aux EEG channels, the Muse 2's AUX
  input, telemetry and control replies. The driver emits a `raw` event before
  decoding, so a packet a decoder rejects is still captured. The recording now
  also says which band produced it (`muse-s-athena` instead of always
  `muse-2`). A capture over the API's cap is left behind with a warning rather
  than failing the upload.
- Interface: the entry screen's look carries into the app. A collapsible sidebar
  (icon rail, opens over the page on hover) replaces the top header and gains
  Home, Protocols and the account; a light/dark switch in the sidebar (stored
  choice, else the system setting, no flash on load); trails, terrain paths and EEG
  channels are drawn in the ribbons' four colours; titles use Manrope; primary
  buttons are ink instead of blue. Sign in, register and the other auth screens sit
  on the dark ribbon ground. New Home page (start a trail, the week, recent trails
  drawn from their own data), now the landing page after sign-in. Recording and
  protocol runs switch to a full-screen focus mode. Removed the old `AppHeader`,
  `Wordmark` and the unused `TrailIllustration`; the protocol screens drop the
  Tailwind default palette for the design tokens.
- Record page: the Muse S Athena records too. Its multiplexed BLE protocol (one
  characteristic, 14-bit samples, 256 kHz device clock) has its own decoder in
  `src/lib/muse/athena.ts`; which generation is on the head is detected after
  pairing, not guessed. Starting it takes a two-step handshake (primed on
  `p21`, halted, then `p1034`, each start followed by its own `L1`); a band
  that is asked only once stays silent. fNIRS is not recorded: the optics
  stream arrives, because no preset gives motion without it, and is discarded
  in the decoder, so a session file is the same four electrodes plus motion
  whichever headband produced it, and an Athena has no PPG rows. Packets now travel with the index of their first sample on the device
  clock, so nothing above the driver depends on a band's packet size. The
  session header gains `device_model`.
- Record page: headband diagram with the four electrodes coloured by contact quality; the Muse's other sensors (accelerometer, gyroscope, PPG) are shown live and recorded into an `extras.csv` sidecar uploaded next to the session.
- Record page (sprint 11, step 2): Start/Stop a free session, summary sheet (duration, missing samples, clock, jitter), upload of the canonical Brain Trails session CSV straight to storage and into the pipeline.
- Record page (sprint 11, step 1): pair a Muse 2 over Web Bluetooth, four contact-quality lights, live 10 s signal, device card (battery, packet rate, lost packets, fitted clock). Own BLE driver (`src/lib/muse`) with a simulated headband for tests and non-production environments.

- Header: only the section being viewed is marked active. `/recordings` starts
  with `/record`, so both pills used to light up at once.

- Design system (Apple-inspired): monochrome tokens, system font, translucent chrome,
  press feedback and shared motion tokens; every page redesigned. Recording delete,
  account export/erase, drop-zone upload sheet. See `docs/DESIGN.md`.

- Repository scaffolding: Next.js app, tooling, CI, branch flow (Sprint 00).
