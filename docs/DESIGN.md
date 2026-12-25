# Design system

Two looks live side by side, and a page wears one of them:

- **The glass look** is the app of the person who trains: one painted landscape in the
  Lumentis palette, panels of cream glass, five people, a coin for each game. Its own section is at
  the end of this page.
- **The quiet look**, everything until then, stays for the entry and sign-in pages, the
  recordings and trails, the class areas, the admin pages and the console. A clinic's
  pages wear a third, close to it: "The clinic's area", below.
  Screens move to the glass one at a time (plan V6 of the backend repository); a page
  that has not moved keeps every rule below.

Brain Trails follows Apple's interface principles translated to the web: the
interface disappears, the trail is the only thing that carries colour, and every
motion starts from the current on-screen value and respects reduced motion.

## One room, from the door to the trail

The entry screen's two ribbons of light are trails: the warm one (amber -> cyan,
top left) is where a trail starts, the cool one (violet -> pink, bottom right) is
where it ends. That reading carries the whole product:

- `/` is the brand surface: a dark ground in both appearances, the ribbons
  (`CornerRibbons`, canvas), the name in **Manrope**, one viewport, no scroll.
- The auth flow (`(public)` layout: login, register, pending, verify, privacy) is
  the same room: same ground, the ribbons glide a little further into their
  corners (`retreat`) so the form has the middle, forms on a glass `AuthPanel`. The
  subtree pins `data-theme="dark"`.
- Inside the app the chrome is monochrome and **the trail is drawn in the ribbons'
  four stops** (`--trail-a` .. `--trail-d`, `CHART_THEMES` in `lib/theme.ts`):
  trail plots, trail thumbnails, the EEG channel colours.
  Energy surfaces and every other chart stay neutral.
- A ribbon appears inside the app in one place only: the corner of Home's "Start a
  new trail" card (`.ribbon-glow`), because a trail is about to start there.
- The mark (`Logo`) is the two ribbons folded into a circle: a disc of light, warm
  on one side and cool on the other, each half fading out at its rim, split by the
  one hard edge in the artwork - an S-shaped trail that runs off both ends. It is
  the only coloured object in the chrome.
- **The mark has no ground of its own.** Both halves fade to transparent and the
  trail is punched out of the same mask, so the trail is whatever is behind it: the
  white canvas in the light appearance, the dark one in the other, the entry
  screen's near-black on the brand surfaces. One artwork, nothing to keep in step
  with the theme. It takes no colour props for that reason.
- The tab and app icons cannot inherit a page, so they carry a tile: `app/icon.svg`
  switches it on `prefers-color-scheme`, which is the same behaviour by other means;
  `app/favicon.ico` and `app/apple-icon.png` are raster fallbacks and stay black.
- Titles (`type-display`, `type-title`, `type-heading`, `type-figure`) use Manrope;
  text you read at length stays on the system face.

## The trail

Wherever a trail is drawn - the recording's own picture, the review, the thumbnail
in a list - it is the same object, built from `lib/trailPath.ts`:

- **One curve, not a chain.** The windows are samples, not corners; the drawn path
  is a centripetal Catmull-Rom spline through them, so the trail reads as one
  movement instead of a broken line with a knot at every window.
- **The colour is in the stroke.** No renderer can run a gradient along a path, so
  the ramp is approximated by stroking short runs of the curve in flat colours
  (`TrailRibbon`), thick, with round caps.
- **The windows stay visible, and quiet.** Fine dots in the ground colour where the
  real windows fall, so what you can hover and click is still on screen without the
  path turning into beads. Thumbnails leave them off: at that size they are noise.
- **The ends are marked.** An open ring in `--trail-a` where it starts, a filled dot
  with a soft halo in `--trail-d` where it ends.
- **The picture is framed on the path**, never on the cover. A drawn position is a
  weighted mean of region centres, so a trail always sits well inside the layout it
  was drawn on; framing both together spent two thirds of the picture on landscape
  the session never reached and left the trail a knot in the middle. Regions that
  fall outside the frame are clipped, which is the right reading: you see the part
  of the landscape you were in.
- **A long session is summarised in time**, not sub-sampled (`lib/trailDraw.ts`,
  `trailSamples`). One window per second is thousands of ordered points crossing the
  same middle again and again - a ball of yarn at any zoom - so each drawn sample is
  the mean of the windows it stands for, about 70 samples in all. Every window still
  pulls on the sample that covers it, so an excursion bends the path instead of
  vanishing with the windows a decimation would have skipped. A recording short
  enough to draw whole is drawn whole, and keeps its per-window dots.
- **The ground is the session's own landscape**, and stays neutral: one soft blob per
  region of the Ball Mapper cover, as wide as the time spent there. Only the regions
  the path actually passed through are drawn (`visitedRegions`), and the whole ground
  carries a single opacity, so overlapping regions union into a basin instead of
  compounding. They used to stack with no ceiling, one blob per region of the entire
  cover, and a busy session turned into grey fog that said nothing. One flat picture,
  no camera: the 3D terrain that used to sit behind a toggle read as topography the
  arbitrary units do not support, and hid half the trail behind a ridge.

Smoothing is how the path is _drawn_, never what is measured: the windows are the
data and every renderer still hit-tests them.

## Appearance

Light and dark are both first-class. `data-theme` on `<html>` is the source of
truth: an inline script (`THEME_BOOT_SCRIPT`) sets it before first paint from the
stored choice (`localStorage["bt-theme"]`), else the system setting, which is then
followed live until the user picks one with the sidebar's appearance switch. Any
subtree can pin itself with its own `data-theme`. Tailwind's `dark:` variant reads
the same attribute, but prefer tokens: they already flip.

## App shell

`AppShell` (`(app)` and `(admin)` layouts) is a 64 px rail of icons on the left
that opens into a 240 px labelled panel on hover or keyboard focus, drawn **over**
the page so nothing underneath moves. The panel ground is a scaled pseudo-element
and the labels fade (transform and opacity only); opening waits 120 ms so a pointer
crossing the rail does not flash it. Below `md` the rail becomes a drawer behind a
slim top bar. The rail holds the sections, the account, the appearance switch and
sign out: pages carry no chrome of their own.

**Focus mode** (`useFocusMode`, `data-focus` on `<html>`): while a session is being
recorded or a protocol runs, the rail and the top bar slide away and the page gets
the whole screen.

## Tokens (`src/app/globals.css`)

| Group    | Tokens                                                              | Rule                                                                                             |
| -------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Surfaces | `canvas`, `surface`, `surface-2`, `surface-3`                       | Off-white / blue-black. No gradients on chrome.                                                  |
| Text     | `ink`, `ink-2`, `ink-3`                                             | Three greys. Body is `ink`, secondary `ink-2`, captions `ink-3`.                                 |
| Lines    | `hairline`, `hairline-strong`                                       | Separators are hairlines, never heavy borders.                                                   |
| Accent   | `accent`, `accent-hover`, `accent-soft`, `on-accent`                | Interaction is ink, not a hue: primary buttons are ink pills, focus rings are ink.               |
| Status   | `ok`, `warn`, `danger` (+ `-soft`)                                  | Status only: badges, banners, destructive actions.                                               |
| Trail    | `--trail-a` .. `--trail-d`, `--trail-start/end`, `--trail-gradient` | Time runs amber -> cyan -> violet -> pink. Deeper stops in light. Same values in `lib/theme.ts`. |
| Motion   | `assets/motion/motion.css` (`--m-*`)                                | Only `transform` and `opacity`; every duration is a token; reduced motion centralised.           |
| Radii    | `--radius-control` 12, `--radius-card` 18, `--radius-sheet` 22      | Buttons and segmented controls are pills.                                                        |

Charts (Plotly, uPlot, three.js) cannot read CSS variables, so `useChartTheme()`
mirrors the palette for them and re-renders when the appearance flips.

## Type

Two faces in the whole app, loaded once at the root (`src/app/fonts.ts`, self-hosted by
next/font) and named only through `--font-display`, `--font-sans` and `--font-mono`.
The person's room uses one of them; the desk uses both.

| Face                       | Job                                                                                        | Why this one                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Atkinson Hyperlegible Next | Everything read or pressed, in both rooms; and every title of the person's room, in bold.  | Drawn by the Braille Institute so that look-alike letters differ (I l 1, O 0 with its slash, rn and m, b d p q are not mirrors). That confusion is what slows an older reader first. |
| Source Serif 4, semibold   | Titles at the desk (the clinic's pages, the admin's): of a page, of a panel. Nothing else. | A sturdy serif with open shapes and little contrast between thick and thin. One weight, so a title is never "more".                                                                  |
| Atkinson Hyperlegible Mono | A code copied by eye: a one-time code, a link, a key.                                      | The same letters at one width; loaded only by the page that shows one.                                                                                                               |

No other face: no system stack as a design choice (it is only the fallback while a face
loads, with matched metrics), no third family for a "brand" moment. A number is set in
the sans, with `tabular-nums` where it changes or is compared.

Each room keeps to its own, set once on its skin, so a class cannot add another
(`src/app/fonts.test.ts` holds both):

- **the person's room** (`data-skin="glass"`) and the entry screens that share its look:
  **one face, two weights**. Regular to read, bold for what names or starts something;
  `font-medium` and `font-semibold` both read as bold there. A title is larger and bold,
  never the serif: a second face for the greeting read as "many fonts", and the same
  page had to speak with one voice. The desk's title classes (`type-title` and the
  others), where an entry screen uses them, are in this face too.
- **the desk** (`data-skin="clinic"`): the serif for titles; the sans regular, medium for
  a name in a row, semibold for a label or a button. Nothing heavier: at 13 to 15 px a
  bold fills its own counters.

Sizes: the person's room has **four on a screen** and no more (`--g-title` 34,
`--g-heading` 22, `--g-body` 20 for what is read, `--g-small` 17 for what is said in
passing; a button's label is the body's size in bold, the bar's names the small one),
all scaled by the text size the person chose, nothing under 17 px. More steps than
these read as noise. At the two larger text sizes the bar's names grow less than the
rest, so that five places still fit a phone. The desk uses 26 (title), 17 (section),
15 (text), 14 (second line), 13 (note, table head); nothing under 13 px. Tracking is 0
everywhere but the small capitals of `type-eyebrow`: both faces are spaced by their
makers for reading, and tightening them undoes it.

Classes: `type-display`, `type-title`, `type-heading` (serif at the desk) and
`type-figure`, `type-subhead`, `type-body-lg`, `type-caption`, `type-eyebrow` (sans).

## Primitives (`src/components/ui.tsx`)

`Button` (primary / secondary / ghost / danger, sm / md / lg; `buttonClass()` gives
a `Link` the same look without nesting a button in it), `Input`, `Select`,
`Textarea`, `Field`, `Card` (`inset` for lists), `SectionTitle`, `ListRow`,
`KeyValue`, `Stat`, `Segmented`, `ErrorBanner`, `Skeleton`, `Spinner`,
`EmptyState`, `Icon`. Modal work goes through `Sheet` (scrim + materialising
panel, Escape/scrim to dismiss, non-dismissible while a mutation runs).

## Rules of thumb

- Feedback on pointer-down (`.pressable`), never only on release.
- Enter and exit along the same path; sheets scale from centre, toasts drop from
  the top and leave the same way.
- Skeletons shimmer, they do not blink. Progress bars only when the percentage is
  real (uploads); otherwise a spinner and honest copy.
- Confirmation dialogs only for destructive, irreversible actions (delete
  recording, delete account).
- Copy is short and specific: "Recordings", "New recording", "Delete everything".
- In the quiet look: no mascots, no decorative illustration beyond the trail itself, the
  mark and the ribbons: full on the entry and auth screens, one still glow on Home's
  new-trail card, nowhere else. The five people and the coins belong to the glass look
  and never appear on a clinic's page or in the console.
- Thumbnails of a trail are drawn from its own analysis (`TrailThumb`); a recording
  without one says so instead of showing a stand-in shape.

## The glass look

For people who may be older than whoever draws it: large words, large targets, one
thing to do per screen, and somebody pleasant to do it with. `/admin/gallery` shows
every piece in every state; look there before writing a new one.

### Where it lives

`GlassRoot` (`src/components/glass/`) sets `data-skin="glass"` on the app's shell, never
on `<html>`, and loads `src/app/glass.css`: every rule in that file sits under that
attribute, and a test keeps it so. It also remaps the tokens of `globals.css`
(`--ink`, `--surface`, ...), so a primitive of `ui.tsx` placed inside takes its colours.
`data-skin="clinic"` in the same file is the clinic's area, further down.

A person's choices are attributes: `data-text` (`normal`, `large`, `xlarge`),
`data-transparency="off"`, `data-motion="off"` (the last two also follow the system),
and the moment of the day, `data-scene` (`morning`, `sunset`, `night`). A scope given
no moment is in the document's: `SceneKeeper`, mounted by `GlassRoot`, keeps
`data-scene` on `<html>` at the hour's moment or at the one the person holds
(`lib/scene.ts`, `lib/look.ts`), and a script in `<head>` writes it before the first
paint, so a page opened at night is never drawn in daylight first. While a glass scope
is on the page the document's appearance (`data-theme`) is held to match it, dark by
night and light otherwise, because the charts and the games read that.

### The palette

Every colour of the person's room is one of the named colours below or a transparency
of one. They are declared once, as `--p-*` at the top of `glass.css`, and named in
`src/components/glass/tokens.ts`; `palette.test.ts` holds the stylesheet to them. **The
names and values are the phone app's** (`brain-trails-app`: `docs/PALETTE.md` and
`src/components/glass/tokens.ts`): a change is made in both repositories or in neither.

The rule, in words:

- **The logo's blues** are what is read and pressed: navy ink, navy main buttons and
  the active place, the dots between coins.
- **The logo's orange** is the accent: the "here" and "yours" tone, the dot on the bell.
- **Cream** is the paper everything is written on (panels, the bar, fields). What a
  character says is not a panel: it is a white speech balloon with an inked outline.
- **The landscape** is the same on every screen and changes with the hour, three times
  a day (below). Nothing is drawn on it but a small flag on the highest hill: the goal.
- **No red.** Red beside green is lost on many eyes, so nothing is told by red: a
  problem is told by its mark and its words (the mark in a deep amber, `warm`; the words
  in ink, because amber on cream is short of 7:1), and something new by an amber dot
  (`alarm`). The status colours of `globals.css` (`--danger`, `--warn`, `--ok`) are
  remapped inside the room: ink or navy on a pale amber or blue ground. A test holds the
  palette to this.

Colour that asks to be looked at is kept for the one thing on a screen that matters:
what starts something (navy) and where the person is (orange). Not loud (blue, green
and orange at full strength together read as a cacophony) and not washed out (a pale
sage version read as a hospital): these values, not others.

| Name           | Value     | Used for                                             |
| -------------- | --------- | ---------------------------------------------------- |
| `navy`         | `#435191` | buttons, the active place, the flag                  |
| `blue`         | `#83a7e3` | the dots between coins; the active place after dark  |
| `sky`          | `#bad7f0` | the main button and links after dark                 |
| `orange`       | `#eba651` | the foot of the "sun" button, a waymark's band       |
| `cream`        | `#f5f1e5` | solid panels, the "mine" paper                       |
| `night`        | `#10201c` | the dark icon's ground                               |
| `ink`          | `#1c2548` | every word by day; the balloon's outline             |
| `navyDeep`     | `#343f78` | the foot of the main button, links                   |
| `slate`        | `#56608a` | outlines of fields and quiet buttons                 |
| `mist`         | `#dfeaf8` | the "behind me" paper, initials                      |
| `paper`        | `#fcf9f1` | panels (drawn a little see-through over the land)    |
| `orangeLight`  | `#f6c877` | the "here" and "yours" tone                          |
| `clear`        | `#cfe6fa` | the sky by day                                       |
| `haze`         | `#9fc3ec` | the distance by day                                  |
| `meadow`       | `#c4e8b0` | the meadow by day                                    |
| `hill`         | `#93d0a0` | the hills by day                                     |
| `sunPale`      | `#f9dc7a` | the sun by day                                       |
| `grove`        | `#74b98c` | a wood seen from afar; a notebook's cover            |
| `pine`         | `#3f7a5c` | a notebook's cover                                   |
| `rock`         | `#e2cba6` | the desk the diary lies on                           |
| `rockDeep`     | `#c6a577` | the edge of a page of the diary                      |
| `earth`        | `#9c7248` | trodden earth; a notebook's cover                    |
| `wood`         | `#2f5f47` | brambles in the pictures of "Why trails"             |
| `peach`        | `#fde7c9` | the sky at sunset                                    |
| `glow`         | `#f6c98f` | the distance at sunset                               |
| `lavender`     | `#b3c3f0` | the meadow at sunset                                 |
| `lavenderDeep` | `#8ea6e6` | the hills at sunset                                  |
| `sunLow`       | `#f4a261` | the sun at sunset                                    |
| `dusk`         | `#17223f` | the sky by night                                     |
| `duskFar`      | `#22305a` | the distance by night                                |
| `duskHill`     | `#1c3a4a` | the hills by night                                   |
| `duskMeadow`   | `#24485a` | the meadow by night                                  |
| `duskPaper`    | `#111a33` | the paper by night                                   |
| `moon`         | `#f3e6b8` | the moon                                             |
| `star`         | `#fff8ea` | every word by night                                  |
| `warm`         | `#8a4b12` | a problem's mark                                     |
| `alarm`        | `#d98a2b` | the dot of something new                             |
| `white`        | `#ffffff` | the balloon by day, a field, what is written on navy |
| `inkSoft`      | `#333f6b` | the quieter ink, for a line under a title            |
| `starSoft`     | `#e0e6f2` | the quieter ink by night                             |
| `slateLight`   | `#a9b8d6` | outlines of fields by night                          |
| `warmLight`    | `#ffe0d8` | a problem's mark by night                            |
| `shadow`       | `#000614` | the shade under a panel and behind a sheet, by night |

The last six are colours the phone app paints with (its `COLOURS`) without a name in its
palette; they are named here so that nothing in the stylesheet is unnamed. The six
games' coins, the five people, the drawings of the context questions and the island keep
their own colours, on purpose: they are pictures, not the room.

### The three moments

One landscape, painted three times a day (`SCENES` in `tokens.ts`):

| Moment            | When     | Sky     | Distance  | Land                       | Sun       |
| ----------------- | -------- | ------- | --------- | -------------------------- | --------- |
| Morning and day   | 5 to 17  | `clear` | `haze`    | `hill`, `meadow`           | `sunPale` |
| Sunset, kept soft | 17 to 21 | `peach` | `glow`    | `lavenderDeep`, `lavender` | `sunLow`  |
| Night             | 21 to 5  | `dusk`  | `duskFar` | `duskHill`, `duskMeadow`   | `moon`    |

Morning and sunset share the day's paper and ink; by night the paper is `duskPaper` and
the ink `star`. The person can hold one moment in "Text and light": By the hour, Day,
Sunset, Night (`bt-light` in this browser). Left alone the room follows the hour, and a
device kept dark is in the night. Whoever chose "Day" or "Evening" before there were
four (kept then as the app's appearance, `bt-theme`) still holds the day or the night.
No screen has a sky of its own: moving between places changes nothing but the words.

### The diary, another place

The companion's diary (`/path/notebooks`, `/path/notebook/[number]`, `/path/page/[page]`,
and on a phone the notebook's view of the path) is not glass on a landscape: it is paper
on a desk, so that it is told apart at a glance. `Screen` takes `ground="desk"` in place
of the landscape, and `components/story/Paper.tsx` has the pieces: `Cover` (a notebook
from outside: its colour, its spine, a paper label), `OpenBook` (two pages held by rings,
side by side from 640 px of room, one over the other on a phone), `PaperSheet` (the
margin's blue line; `cream` for the person's own page), `Written` (words on the paper's
lines, which keep to them at every size of text) and `Taped`. The words stay in the
room's one face, in the day's ink on pale paper also by night. Nothing else uses them.

### Rules

| What         | Rule                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Words        | Body 20, 23 or 27 px; nothing under 17 px. One face, two weights, four sizes on a screen (see Type).                                        |
| Targets      | 56 px at least, and larger with the text (the three round buttons over the map: 52). One main button per screen.                            |
| Contrast     | 7:1 for text on any panel over any point of the landscape, in each of the three moments; 4.5:1 for a title on the sky (`contrast.test.ts`). |
| On the sky   | Titles and one short line, above the horizon, beside the sun and never on it. Everything else is on a panel.                                |
| Blur         | `Panel` is the only place with it. Glass inside glass does not blur again.                                                                  |
| Transparency | Turned off (by the person, the system or an old browser), panels are solid and nothing else changes.                                        |
| Motion       | Slow loops of the figures and of at most one coin. Turned off, everybody stands still in their pose.                                        |
| State        | Never by colour alone, and never by red: a tick, a padlock, a ring, a dotted edge, an amber mark, and the words for a screen reader.        |
| Drawing      | Flat: no outline, gloss, gradient or soft shadow on figures and coins. No emoji, no pictures from elsewhere.                                |

### Small windows and the largest text

In the bar each place is as wide as its word: at the largest text on a 360 px phone the
five names stay whole and apart. A row of coins shrinks together (`GameRow`), so a round
to measure and three games fit the same phone.

The main button is on the first screen and above the bar, always: `Foot` keeps it there,
and what it covers can be scrolled clear of it. Under 700 px of height the figures step
back; with the largest text as well they leave, with the sun and the balloon's tail. The
last thing on a page rests clear of the bar (`--g-bar-room`). Cards made for the
workspace and shown here go in `g-cards`, which brings their small print to 17 px.

Today, the path, the games and "how it is going" are arranged to be read at a glance on
a phone (375 x 812, the usual text size) without scrolling: the day's session is one
card, the path's stages and the areas of "how it is going" are rows in one panel, the
six games stand two across, the monthly round's two buttons side by side. Settings and
lists scroll. The phone app shrinks a screen that does not fit; the webapp does not, so
with the larger text sizes, or with everything a clinic can add to a day, these pages
scroll.

### The landscape

`Backdrop`: sky, sun, one far hill, near hills, and a small flag on the top of the far
hill: the goal. **One landscape for every screen**, in the moment's colours (above);
none asks for a sky of its own. It is quiet: nothing small is painted on it, because
words stand on these hills, on them or on glass that lets them through, and a dot
beside a letter reads as part of the letter. The flag is two filled shapes, not lines.
The dotted trail is drawn where it means something: between the coins of a day, and in
the pictures of "Why trails". The ground begins at `horizon`, which grows with the
text. `Screen` puts the landscape, the column and the bar together; in a wide window
the same bar becomes a column on the left.

### Today

Arranged as in the phone app (`TodayScreen` there, `components/today/Today.tsx` here):

- **the date and the greeting** on the sky, with a little room above them, and **the
  bell** at the top right (`Bell`). What is new is behind it, on `/notices`
  (`components/notices`): the clinic's message while it is news, the monthly round when
  it is ready, and the ways to the messages and to the reminders' settings; "nothing
  new" when there is nothing. A dot on the bell, amber, when there is something, and
  the words for a screen reader. The day tells the bell: a bell that asked for the
  program itself would ask again each time Today is redrawn.
- **the land starts low**, and whoever comes along stands on it at the right, whole,
  beside what they say in **a speech balloon** on the left (`Saying`): white by day,
  with an inked outline and a tail towards the figure. Not a face on a disc and not a
  panel: a panel holds what the app shows, the balloon what somebody says. On the days
  for it (every other day, the same all day) the balloon carries a sentence about the
  app instead of the character's own greeting (`lib/about.ts`, `app.about.*`): nobody
  is told about a plan they are on, a clinic's patient about no plan. A long sentence
  is said in the smaller size, so the balloon stays beside the figure.
- **the day's session is one card that starts it when pressed** (`SessionCard`): its
  name, how long, the coins, a round play mark. The card carries the button's name for
  a screen reader and what it holds as its description; there is no separate large
  button. The headband, where it may be used, is **a row at the card's foot**, under a
  line: its mark on a round, "With the headband" in bold, what it adds in a few words,
  an arrow. What stands in its way (the profile, what the clinic sees) is the same row
  with its sentence and what to do; where no headband can connect from this device the
  row says from where one does, and is not pressed. The same card stands at the head of
  the path, and starts from there too.
- **the week's rhythm** under it; then, for a clinic's patient, what the clinic assigned:
  **a row each** on one panel (its name, whose it is, how long), and the rest (what it
  is, the carer's note, by when, what is needed) with the button that starts it on a
  sheet, one press away. With something under it the session's card is the short one,
  without the names under its coins.
- on a phone the page **shares the room that is left between its parts** (`Screen`'s
  `spread`), instead of leaving it all above the bar.

**Each of these pages is read whole on a phone (375 x 812) without scrolling**: Today
with the headband's row or an assignment, the path with a clinic's rhythm, "how it is
going" with the monthly round. Room is found between things and beside them, never in
the text: the four sizes stay as they are. The fullest pages ask for the closer spacing
(`.g-fit`: a smaller gap, a figure a little smaller at a phone's height; inside the
container query for a phone's width, so a wide window is not touched); on the path,
what the clinic asks for each week is said once, under the title, where it also says
whose path it is; in "how it is going" the areas' coins are small and the panel's edge
narrow, so that each sentence keeps to one line. Lists and the pages of settings may
scroll; so does Today with several assignments.

### The picture on "how it is going"

Beside the three sentences, which stay as they are, the page draws the person's own
practice (backend decision V6-0007; the phone app's `ProgressScreen` is the same):

- **the month**: one sentence with the days played, and a stamp per day of the month on
  two lines. A played day is filled, today is ringed, every other day is an outline: a
  day not played and a day to come look the same;
- **a ladder** beside each area's name: the game's levels as small steps, filled up to
  the highest the person reached, said in words to whoever does not see it. It never
  steps down, and before the first round there is none;
- **"Stronger than the average for your age"**, only where the backend says `true`: ink
  on the accent's paper with a small flag on a hill, never orange letters on cream.

A played day and a step reached are the room's navy; nothing is red or green; nothing is
grey for "not yet". What is not said has nothing in its place. The header has its title
alone, and the month shares one sheet with the areas, so the page is still read whole on
a phone with the monthly round on it.

### The cast

Five people who train too. Each is one shape, so they are told apart from afar: Frank an
oval, Maria a circle, Paolo a square, Rosa a line, Laura a triangle. They are drawn from
data (`src/components/cast/shapes/`):

- two flat tones per part, divided by an S, the same line as in the mark;
- a limb is one tapered ribbon of constant length; a pose says where the hand goes and
  the elbow follows (`figure.ts`);
- everybody wears the dotted trail: buttons, braces, a scarf, a strap.

`Character` is somebody whole, `Portrait` their face on a disc for the small places;
`Saying` is the whole figure beside a speech balloon, `Speech` the face beside the
words on a panel. Give people who stand together the same `size`: their heights
compare. Their shoes and hair can be white, so they stand on the landscape, not on a
pale panel.

They are described by what they like and do well, never by something missing. What they
say comes from `voice.ts`: a fixed rule on the date and the moment, so a day always looks
the same, and nobody's results choose the words. A line never states a number, makes a
comparison, speaks of health or jokes about forgetting; `consumerWords.test.ts` checks
it in every language.

### The coins

One per game: an object with a small face, in full colour, on a flat disc in the colour
of what it trains, with a hard-edged shadow. They stay apart at 48 px and in grey. The
same drawing opened up (`GameScene`) is the top of the game's page. The games themselves
keep their own look. A coin is the only thing in a game's own colour: on the games'
page each stands on a tile of the room's paper (`GameTile`), two across on a phone; a tick
or a padlock on a coin is in the palette's navy and ink. The tiles are all as high as the
highest, with the coins on one line at the top and the badges on one line at the bottom,
in the order the story opens the games; one not open yet is in outline, with "From page
8" where the level would be. The story's first try-outs have a coin each too
(`coins/trialArt.tsx`, copied from the phone app), in six more colours.

### The pictures of "Why trails"

Six small landscapes, one per card (`TrailArt`): the sky, a mountain, two hills and the
sun in the moment's colours, a trail in round white dots (smaller and paler where it is
closing), brambles in the palette's `wood`, and the marks people leave in the logo's
colours: a navy post with an orange band, a cairn of three stones, a signpost
(`--g-art-*`, with their own values after dark). Flat, no
words, always decoration. The shapes are data shared with the phone app
(`components/trails/art.ts`); each app draws them its own way. A card with its picture
fits a phone without scrolling at the usual text size, so the page has no bar of places.

### The island

The person's landscape is one landscape, not pieces put together: the ground is one
surface, and a lake, a wood, a mountain and a meadow are what that surface becomes where
the data says so. Everything on it is a flat colour in soft light, in the tones of the
painted landscapes. White mist lies where the person has hardly been; it is never grey,
and never called missing. It keeps its own colours (it is a picture), and stands on the
moment's landscape like every other page.

- **Where the backend rendered it, the island is the picture of its 3D model**: whole,
  still, as wide as its column, the same picture the phone app shows. A place chosen in
  the list gets a small flag (an ink pole, an orange pennant), stood on its ground by
  the camera's own numbers. Nothing else is drawn on the picture.
- **Otherwise it is the island this browser draws** (the only thing in 3D drawn here):
  it turns by a finger and by two buttons, moves slowly, and stands still when motion is
  off; a browser without WebGL gets it flat, from above.

The list beside it says the same in words, and a place chosen there comes to the front
with a flag on it.

### The headband's points

`HeadbandFit`: Frank straight on, as in a mirror, the four points joined to their names. A
tick, an exclamation mark or an empty disc says how each is, and one sentence under it
says the one thing to do now. Never four problems at once.

## The clinic's area

`data-skin="clinic"` (`DeskShell`): warm paper and dark green ink, light, dense, with the
Brain Trails mark; the admin's pages stand on the same desk.
No landscape, no glass, no characters. Pages print on A4 in grey, so a state is a word
and a shape before it is a colour. Words name what was measured and when, never whether it
is good; what is missing says why. Nobody is put beside other people.

## The clinic's map

`data-skin="clinic"`: white sheet, dense, printable on a grey printer. Contours at round
values carry the measure; the tint under them (one hue, darker is more) only helps. Fewer
windows than the minimum are hatched, not hidden. The caption with sessions, minutes and
date is part of the picture and is printed with it. Two periods share one scale and one
legend. No red, no green, and no word that judges (`landscapeWords.test.ts`).
