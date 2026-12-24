# Design system

Two looks live side by side, and a page wears one of them:

- **The glass look** is the app of the person who trains: painted landscape, panels of
  glass, five people, six coins. Its own section is at the end of this page.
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

Two faces in the whole app, one job each, loaded once at the root (`src/app/fonts.ts`,
self-hosted by next/font) and named only through `--font-display`, `--font-sans` and
`--font-mono`:

| Face                       | Job                                                         | Why this one                                                                                                                                                                             |
| -------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source Serif 4, semibold   | Titles: of a page, of a panel, of a tile. Nothing else.     | A sturdy serif with open shapes and little contrast between thick and thin, so it holds at a title's size for tired eyes. It is the app's voice; one weight, so a title is never "more". |
| Atkinson Hyperlegible Next | Everything read or pressed: text, labels, buttons, figures. | Drawn by the Braille Institute so that look-alike letters differ (I l 1, O 0 with its slash, rn and m, b d p q are not mirrors). That confusion is what slows an older reader first.     |
| Atkinson Hyperlegible Mono | A code copied by eye: a one-time code, a link, a key.       | The same letters at one width; loaded only by the page that shows one.                                                                                                                   |

No other face: no system stack as a design choice (it is only the fallback while a face
loads, with matched metrics), no third family for a "brand" moment. A number is set in
the sans, with `tabular-nums` where it changes or is compared.

Weights are a rule of the room, set once on its skin, so a class cannot add another:

- **the person's room** (`data-skin="glass"`): regular to read, bold for what names or
  starts something. `font-medium` and `font-semibold` both read as bold there.
- **the desk** (`data-skin="clinic"`): regular, medium for a name in a row, semibold for
  a label or a button. Nothing heavier: at 13 to 15 px a bold fills its own counters.

Sizes: the person's room has its tokens (`--g-title` .. `--g-nav`, all scaled by the
text size the person chose, nothing under 17 px). The desk uses 26 (title), 17 (section),
15 (text), 14 (second line), 13 (note, table head); nothing under 13 px. Tracking is 0
everywhere but the small capitals of `type-eyebrow`: both faces are spaced by their
makers for reading, and tightening them undoes it.

Classes: `type-display`, `type-title`, `type-heading` (serif) and `type-figure`,
`type-subhead`, `type-body-lg`, `type-caption`, `type-eyebrow` (sans).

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
`data-light` (`day`, `evening`; absent, it follows the app's appearance),
`data-transparency="off"`, `data-motion="off"`. The last two also follow the system.

### Rules

| What         | Rule                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Words        | Body 20, 23 or 27 px; nothing under 17 px. Two faces and two weights (see Type).                              |
| Targets      | 56 px at least, and larger with the text. One main button per screen.                                         |
| Contrast     | 7:1 for text on any panel over any point of any landscape; 4.5:1 for a title on the sky (`contrast.test.ts`). |
| On the sky   | Titles and one short line, above the horizon, beside the sun and never on it. Everything else is on a panel.  |
| Blur         | `Panel` is the only place with it. Glass inside glass does not blur again.                                    |
| Transparency | Turned off (by the person, the system or an old browser), panels are solid and nothing else changes.          |
| Motion       | Slow loops of the figures and of at most one coin. Turned off, everybody stands still in their pose.          |
| State        | Never by colour alone: a tick, a padlock, a ring, a dotted edge, and the words for a screen reader.           |
| Drawing      | Flat: no outline, gloss, gradient or soft shadow on figures and coins. No emoji, no pictures from elsewhere.  |

### Small windows and the largest text

In the bar each place is as wide as its word: at the largest text on a 360 px phone the
five names stay whole and apart. A row of coins shrinks together (`GameRow`), so a round
to measure and three games fit the same phone.

The main button is on the first screen and above the bar, always: `Foot` keeps it there,
and what it covers can be scrolled clear of it. Under 700 px of height the figures step
back; with the largest text as well they leave, with the sun, and on Today
the button comes before the coins (`g-today`). The last thing on a page rests clear of
the bar (`--g-bar-room`). Cards made for the workspace and shown here go in `g-cards`,
which brings their small print to 17 px.

### The landscape

`Backdrop`: sky, sun, one far hill, near hills. Six palettes (`data-sky`), chosen by the
hour (`skyAt`) or by the screen. Nothing small is painted on it: words stand on these
hills, on them or on glass that lets them through, and a dot beside a letter reads as
part of the letter. The dotted trail is drawn where it means something: between the
coins of a day, and in the pictures of "Why trails". The ground begins at
`horizon`, which grows with the text; whoever stands in the header has their feet on the
panel below, a little above it. `Screen` puts the landscape, the column and the bar
together; in a wide window the same bar becomes a column on the left.

### The cast

Five people who train too. Each is one shape, so they are told apart from afar: Frank an
oval, Maria a circle, Paolo a square, Rosa a line, Laura a triangle. They are drawn from
data (`src/components/cast/shapes/`):

- two flat tones per part, divided by an S, the same line as in the mark;
- a limb is one tapered ribbon of constant length; a pose says where the hand goes and
  the elbow follows (`figure.ts`);
- everybody wears the dotted trail: buttons, braces, a scarf, a strap.

`Character` is somebody whole, `Portrait` the face beside what they say. Give people who
stand together the same `size`: their heights compare. Their shoes and hair can be
white, so they stand on the landscape, not on a pale panel.

They are described by what they like and do well, never by something missing. What they
say comes from `voice.ts`: a fixed rule on the date and the moment, so a day always looks
the same, and nobody's results choose the words. A line never states a number, makes a
comparison, speaks of health or jokes about forgetting; `consumerWords.test.ts` checks
it in every language.

### The coins

One per game: an object with a small face, in full colour, on a flat disc in the colour
of what it trains, with a hard-edged shadow. They stay apart at 48 px and in grey. The
same drawing opened up (`GameScene`) is the top of the game's page. The games themselves
keep their own look.

### The pictures of "Why trails"

Six small landscapes, one per card (`TrailArt`): the sky, a mountain, two hills and the
sun in the tones of the landscape they are shown on, a trail in round cream dots (smaller
and paler where it is closing), brambles a shade darker than their hill, and the marks
people leave: a post with a coloured band, a cairn of three stones, a signpost. Flat, no
words, always decoration. The shapes are data shared with the phone app
(`components/trails/art.ts`); each app draws them its own way. A card with its picture
fits a phone without scrolling at the usual text size, so the page has no bar of places.

### The island

The only thing in 3D. It is one landscape, not pieces put together: the ground is one
surface, and a lake, a wood, a mountain and a meadow are what that surface becomes where
the data says so. Everything on it is a flat colour in soft light, in the tones of the
painted landscapes. White mist lies where the person has hardly been; it is never grey,
and never called missing. It turns by a finger and by two buttons, moves slowly, and
stands still when motion is off. The list beside it says the same in words, and a place
chosen there comes to the front with a flag on it.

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
