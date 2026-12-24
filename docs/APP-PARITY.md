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
  - `deliberate`: the same thing, done differently on purpose (a time field here, two
    buttons there);
  - `owed`: what the app has and this site does not yet. It is printed on every run
    and is not drift; its line is removed when the thing is built.

A new group of words, a new route or a new file in the app's story that is in none of
these lists is drift: either it is brought here, or it gets a line and a reason.

`app.commit` in `scripts/app-parity.json` is the commit of the app the copies were
made from; `npm run story` writes it. The check says when the app has moved on since.

## How each thing is shared

- **Copied, never edited here**: the story (`src/story/`, `public/art/story/`), the
  island's picture rules (`src/lib/islandPicture.ts`), the prototype games
  (`src/prototypes/games.json`, `public/prototypes/`). A change is made in the app and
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

## What is owed today

The trail to the flag, the app's neurofeedback as a walk on the person's own island
(`src/features/hike`, `src/lib/hike` there), is not on this site. It stands on the
neural hike progress and the flow distance (`src/lib/neurofeedback/neuralHike.ts`,
`navigation.ts`), which reached `beta` with frontend PRs 260 and 265 after the branch
of the complete app was cut. With those in the branch the work is: copy the app's pure
modules (`trail.ts`, `walk.ts`, `block.ts`, `ground.ts`, `run.ts`, the scene's shapes)
as twins, give them this site's signal (`useCapture`'s packets) and live room, draw
the stage for the DOM on the island's picture (`IslandModel` already places a point by
the camera's numbers), and mount it in `TodaySession` after the last game of a session
with the headband, writing between the steps as the moment with Frank does. What a
browser cannot do as the phone does: nothing in the walk itself; the headband here is a
real one over Web Bluetooth (the app's is simulated, in its test builds only), so the
walk can only be tried with a headband on, a map with a preset, and the live service.
