# In step with the phone app

The same person uses this site and the phone app (`brain-trails-app`, React Native), on
the same account and the same backend. Whatever they see in one they see in the other:
the same screens, the same words, the same rules and numbers. Each draws in its own way
(DOM and CSS here, native views there); what is said and what is done is one thing.

This page says what the two share, how each shared thing is kept the same, and how to
see at a glance whether they still are.

## The check

```bash
npm run parity -- ../brain-trails-app     # the default path: it can be left out
```

`scripts/app-parity.mjs` reads this checkout and a clone of the app, changes nothing,
prints what differs section by section and **exits non-zero on drift**. It is not part
of CI and must not be: the app's repository is not there. Run it before asking for a
review of anything in the person's room, and after the app has moved.

| Section      | What is compared                                                                                            | Brought in step with             |
| ------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Copies       | the story's words, rules and tests, and the other files copied byte for byte, against the app's as they are | `npm run story`, `npm run twins` |
| The drawings | every drawing of the story under `public/art/story/`, and where things are on the valley                    | `npm run story`                  |
| Prototypes   | the stand-in games: their list, versions, manifests and pages                                               | `npm run prototypes`             |
| Twins        | modules kept the same by hand in both repositories, compared as code (comments, imports and layout aside)   | the same edit in both            |
| Words        | the app's own messages (`native.*`) against this site's for the same screens, in English and Italian        | the same sentence in both        |
| Screens      | every route of the app has a page here, and every page of the person's room has a route there               | a line in the table              |

The tables it reads:

- `scripts/app-copies.mjs`: the copies (`STORY`, `TWINS`), each with its file in the app;
- `scripts/app-parity.json`: the twins, which group of the app's words is which group
  here (`messages`), which route is which page (`screens`), and the three lists of
  what is **not** the same and why:
  - `appOnly…` and `webOnly…`: what only one of the two has, by its nature (the app's
    test bench, this site's page for the second factor);
  - `deliberate`: the same thing, done differently because a browser is not a phone
    (Stripe's page is left for here, shown in a sheet there). A preference is not a
    reason: where the two differ and nothing forces it, this site does what the app does;
  - `owed`: what the app has and this site does not yet. It is printed on every run
    and is not drift; its line is removed when the thing is built.

A new group of words, a new route or a new file in the app's story that is in none of
these lists is drift: either it is brought here, or it gets a line and a reason.

`app.commit` in `scripts/app-parity.json` is the commit of the app the copies were
made from; `npm run story` writes it. The check says when the app has moved on since.

## How each thing is shared

- **Copied, never edited here**: the story (`src/story/`, `public/art/story/`), the
  island's picture rules (`src/lib/islandPicture.ts`), the person's notes
  (`src/lib/storyNotes.ts`), how far the valley's map may be moved and enlarged
  (`src/components/story/zoom.ts`), the coins of the first try-outs
  (`src/components/coins/trialArt.tsx`, its tags in the browser's lower case), the prototype games (`src/prototypes/games.json`,
  `public/prototypes/`). A change is made in the app and
  copied again; each file names its source in its first two lines.
- **Twins, changed in both**: the cast's shapes and voices, the coins, the backpack's
  shapes and rule, the positive picture's shapes, the statistics' shapes, Today's and the
  path's rules, the trails' pictures. One edit, made twice; the check compares the code.
- **Copied the other way**: the app takes this site's catalogue of words
  (`npm run messages` there) and its neurofeedback and live-room code
  (`npm run neurofeedback` there). The check notes when the app's copy of the words is
  behind.
- **Written twice**: the screens themselves. The app's `src/features/<name>/` is this
  site's `src/app/(app)/…` and `src/components/<name>/`; the app's own words
  (`native.<group>`) are a group of `messages/*.json` here, named in the table.

## Changing a shared screen

1. Make the change in the app, or here, whichever is at hand, and then in the other.
2. Copy what is copied (`npm run story`, `twins`, `prototypes`), edit what is a twin,
   write the sentence in both catalogues, in both languages.
3. `npm run parity`. What it still lists is either brought in step or written down in
   `scripts/app-parity.json` with its reason.

## The trail to the flag

The app's one neurofeedback block (its `docs/NEUROFEEDBACK.md`) is here too: after the
last game of a session with the headband the person is offered a walk on their own
island, to a flag on the place where they do best in the games. What is whose:

- **The app's, copied as it is** (`npm run twins`): the block and who is offered it
  (`src/lib/hike/block.ts`), the trail, the walker's pace, the ground, the whole run
  without React (`run.ts`), the position room and its socket door (`src/lib/live/`), the
  scene as shapes (`src/components/hike/scene.ts`), the flat island as shapes
  (`src/components/island/flat.ts`), and the app's test world as far as the tests stand
  on it (`src/bench/`: an invented island and map, a live room in memory).
- **This site's, copied by the app**: the mathematics under it (neural hike progress,
  the navigation field, the landscape engine, the live room's reducer).
- **Written here for a browser**: the stage, the scene and the offer
  (`src/components/hike/`), and four small doors the copies come through:
  `src/lib/storage.ts` (the browser's storage), `src/lib/muse/band.ts` (a packet of the
  headband), `src/lib/protocol/hostClock.ts` (`performance.now()`, the clock of this
  site's markers), `LandscapePreset` in `src/lib/brainLandscape.ts`.

What cannot be verified without a real headband and a real landscape is the app's own
list, and it holds here word for word: nothing shows that the progress moves with a
person's state; the real live service was never reached from this block; the backend's
picture was never fetched. On this site the walk ran on the app's test world only: in
the unit tests, and in a browser with the picture of the app's own test island.

## Screen by screen

Every screen of the person's room was read beside the app's on 2026-12-25 (the app at
`4aeb65c`), and where they behaved differently this site was changed to do what the app
does; what the app changed since is said with its version. **Made the same** is what changed here that day; **stays** is what still differs,
and why.

| Screen (here; in the app)                             | Made the same                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Stays                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everywhere                                            | The way back goes where the person came from, and to a fixed place only for whoever arrived by a link. A page that breaks says so in its place, with the bar, and is reported. A round that could not be sent waits and goes later. From 0.5.2: every inner page, also while it loads and when it cannot be read, has the way back and, at the other end of the row, the way straight to Today                                                                                                                                                                                                                                                                                                     | -                                                                                                                                                                                                                                      |
| `/login`; `(out)/sign-in`                             | Show and hide the password; the same sentences for a wrong password, a wrong code, an address to confirm, an account not open yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Help with a spare code when the phone is not at hand is only here                                                                                                                                                                      |
| `/register`; `(out)/register`                         | From 0.5.2: show and hide the password, as in every other place one is typed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | One page here, steps in the app; the choice of a clinic and a check under each field are only here                                                                                                                                     |
| `/join`; `(out)/join`, `invitation`                   | Signed in as somebody else: the list of what the clinic sees can be read, and one button signs out and keeps the invitation. From 0.5.2: show and hide the password; a way out in every state of the page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The link opens the page by itself; in the app it can also be pasted                                                                                                                                                                    |
| `/welcome`; `welcome`                                 | The five in one row, each with their wave or their rest. From 0.5.2: a way back at every step, and "Skip all of this" on the first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | -                                                                                                                                                                                                                                      |
| `/today`; `(tabs)/index`                              | The names of the games on the card, also while a clinic prepares the path; a level that moved names two games as the app does; no card in a shorter form. From 0.5.3: the page's own game, where it is a first try-out, is the first coin and the first of "Why these tasks"                                                                                                                                                                                                                                                                                                                                                                                                                       | After a session's day the site also offers one more, says the medal and the week done                                                                                                                                                  |
| `/path`; `(tabs)/path`, `story/*`                     | The clinic above the title and what it asks for with the week; the story's opening first, also by a direct link; the map or the notebook, whichever was open last; the same for the notebook opened in the list. From 0.5.2: the map is enlarged, made smaller and moved, and explains itself the first time; the diary is a desk with covers, ruled pages held by rings and drawings taped on, one route for a notebook, the page before and after; the person's own note beside a page (`story_notes`)                                                                                                                                                                                           | A wide window shows map and notebook side by side. The map is drawn as shapes at every step; a mouse's wheel scrolls the page unless Ctrl or Cmd is held; the companion's page and the person's stand side by side from 640 px of room |
| `/exercises`, `/exercises/[slug]`; games, play        | Where a person stands in a game is the level the server keeps, with the stars won there; seven levels, five for the lunch; "well done" only for a game that was played; a round is read again once it has arrived; on its page a game's figure is whole, and the lunch does not say there is no clock. From 0.5.2: the page before a game says that it is the instructions, with the game's name and area under it and an outlined button to start. From 0.5.3: every card of one size, in the order the pages open them, the try-outs among the others and closed until their page                                                                                                                | -                                                                                                                                                                                                                                      |
| A game on screen                                      | The browser's Back opens the pause and never loses the round; the text size reaches the game; the pause button in the same corner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The app pauses when the phone turns elsewhere, this site when its tab is hidden                                                                                                                                                        |
| `/today/session`, `/progress/check`; session, check   | Back in the middle does nothing, the screen's buttons are the way out; the sentence from the trail in every pause; the rests left out when no signal comes; the same moments, in the same order. From 0.5.2: a way back on every screen before the session has begun; a rest can be stopped, in two presses; at the end each page of the story has a step back and the way to Today, and the question has room for a note. From 0.5.3: a try-out played to its end stands first in the session's row, done (here in the pauses too); the end names a try-out that a page opens. An interrupted session goes on from its next game, that day and on that device (`src/lib/sessionPlace.ts`, copied) | Opened on the server at the tap, not with the first screen. Two questions before it, Frank's pause and a retry are only here                                                                                                           |
| `/progress`, `/progress/backpack`; progress, backpack | The way to the landscape beside the title, the statistics last in the panel; no notice over data that is there                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | -                                                                                                                                                                                                                                      |
| `/account`; `(tabs)/me`                               | The portrait, who is signed in, the groups with their headings and their order, no values beside the settings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | The app's version and test bench are there only; security and the language are here only                                                                                                                                               |
| `/account/sessions`; sessions                         | A panel for each day with the games as coins, the date in words, a row for each session by its hour where the statistics are open. A session counts on the day it ended, and one with no game is not a day                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | A clinic's shared result opens from here (the app has no such page)                                                                                                                                                                    |
| `/account/statistics`; statistics                     | How to read them, under the title; open to whoever the backend opens them to, with no flag asked here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | -                                                                                                                                                                                                                                      |
| `/account/clinic`; clinic                             | The list of what the clinic sees in one fixed order; with a line this version has no words for, no list and no button, only that a newer page is needed; "later" lasts until the page is opened again; long dates                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | -                                                                                                                                                                                                                                      |
| `/account/reminders`; reminders                       | The time in large with Earlier and Later, half an hour at a time between 07:00 and 21:00; a change is shown at once and the last one stands; no switch for a message with no name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Quiet hours are only here; the browser's push in place of the device's notification                                                                                                                                                    |
| `/account/plan`; plan                                 | Where the plan comes from is said only when it ends, with the date in words                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Stripe's page is left for and come back from                                                                                                                                                                                           |
| `/account/data`; data                                 | A wrong password says so, and nothing typed waits for the next time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | The profile, the copy of the data and the questions before a recording are only here                                                                                                                                                   |
| `/account/companion`, `/account/look`; the same       | The choice is shown at once, and the short answer of the server no longer hides the rest of the account                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | -                                                                                                                                                                                                                                      |
| `/account/trails`; trails                             | The steps' dots under the card                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | -                                                                                                                                                                                                                                      |
| `/messages`, `/notices`; the same                     | The line for emergencies always there; the conversation in one panel, with day and hour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | "Answer" beside a message in the notices; the notice of a newer version is the Android file's alone                                                                                                                                    |
| `/island`; island                                     | -                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The 3D model where there is no picture (flat in the app)                                                                                                                                                                               |
| Signing out                                           | What this device was keeping goes too: rounds and endings not sent, a list put off, an invitation, this browser's messages. Notes not sent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | -                                                                                                                                                                                                                                      |

### Only on this site

The clinic's desk and everything behind it; assigned protocols and shared results; the
real headband. And, in the person's room, for whoever decides what the app gets next:
the second factor's page, the copy of the data, the quiet hours, the free trial and a
game to play offered where a session is refused, the invitation's expiry date, a
password's and an address's check while they are typed.

### Not taken from the app

Seen while reading the two side by side, and left as this site does it, since here the
app is the one to mend:

- a session is opened on the server with its first screen, so going back from it leaves
  an aborted one; its ending is lost if the app is closed on it, and the screen may turn
  off during a game;
- while a page loads or when it cannot be read some pages are blank with no way back, and
  "nothing new" or "nobody follows you" is said before the answer has come;
- the consent's sentences print their link's marks (`<link>`), and an account that was
  refused reads the server's English;
- the last screen praises a session in which nothing was played;
- Android's way back is not held during the walk to the flag;
- the reminder on the device stays after signing out.

On a small phone the app measures a page and draws its picture smaller, so that no word
stands under the buttons (`Yield`); here the same comes from the window's height
(the two rules by height at the end of `glass.css`), and a page that is still longer
scrolls.

## What is owed today

Nothing: `owed` in `scripts/app-parity.json` is empty.
