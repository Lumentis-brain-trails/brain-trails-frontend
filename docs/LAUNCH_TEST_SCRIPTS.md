# Launch QA test scripts (B9 part 1)

Agent A, 2027-01-02. These are manual scripts for **beta** before the February launch. Each step has an expected result; log a bug as a GitHub issue with the script ID (for example `LT-2.3`), the device and OS, and a screenshot. **Don't fix anything in the QA pass.** B9 part 2 (A-W16) turns these into skipped Playwright specs using the simulated headband (see `E2E.md`).

Devices: one recent iPhone and one Android (the minimum OS versions are [ANDREA]), desktop Chrome, and one large-text setting (iOS Dynamic Type at the largest size), because the audience is 60+.

## LT-1 Sign-up (new consumer)
1. Open the landing page and tap "Start free". Expected: the register page; the privacy link works; the note says it is a wellness app, not a medical device.
2. Register with a new email and a weak password. Expected: a clear error in plain words.
3. Register with a strong password, leaving the optional research consent **unticked**. Expected: the account is created; only core consent is recorded.
4. Open the verification email and its link. Expected: verified; landing on onboarding.
5. Choose a companion. Expected: the choice is saved and persists after logout and login.
6. Log out and log in; try the wrong password 5 times. Expected: a rate limit or lockout message, with no account enumeration ("email or password wrong").
7. Account, then Data: export, then delete the account. Expected: the export downloads; after deletion, login fails.

## LT-2 Subscription
1. As a free user, open Account, then Plan. Expected: Free, Basic CA$15.99 and Premium CA$29.99 with renewal wording, trial length and the cancellation path visible **before** payment (A5 row 6).
2. Start the trial. Expected: the trial end date is shown; Premium features unlock.
3. Start checkout for Basic, monthly (web, Stripe test mode on beta). Expected: the Stripe page shows CAD, tax and the renewal; after paying, the plan shows Basic within a minute.
4. Change to Premium. Expected: proration is explained; headband features unlock.
5. Cancel. Expected: access continues to the end of the period; a confirmation email acts as the receipt or contract copy (BC distance-sales rules, A5 row 5).
6. Phone app: tap upgrade. Expected: [ANDREA/Alessio: the store in-app purchase or a web link; confirm the flow]. Check that the store price matches.
7. Failed card (Stripe test card 4000 0000 0000 0341). Expected: a clear error; the plan does not change.

## LT-3 Headband pairing (Muse 2, Muse S)
1. With Bluetooth off, tap "Connect headband". Expected: a plain message to turn Bluetooth on.
2. With Bluetooth on and the headband off. Expected: "not found" with the help diagram (HeadbandHelp).
3. Headband on. Expected: paired within 30 s; the model is detected (Muse 2 / S / Athena).
4. Fit check (HeadbandFit / Preflight) with the headband loose. Expected: the failing sensors are highlighted, with guidance; the session cannot start until the check is good or the user skips explicitly.
5. Fit good. Expected: the check passes; the signal indicator is steady for 30 s.
6. Turn the headband off mid-check. Expected: "connection lost" and a reconnect option; no crash.
7. Repeat on iOS (the Capacitor shell) and Android (native Bluetooth path). Expected: the same behaviour.

## LT-4 First session
1. From Today, tap the one-tap session. Expected: the first chapter of Frank's story, then games; no medical wording.
2. Play without a headband (Basic). Expected: the games adapt; no headband prompts block progress.
3. Play with the headband (Premium). Expected: live focus feedback; the disclaimer "not a medical test" is visible at the end.
4. Quit halfway. Expected: recorded as aborted; resuming later works.
5. Finish. Expected: done, a streak, the next session scheduled; the landscape updates within a few minutes (worker).
6. Check Statistics. Expected: the session is listed; no raw EEG numbers labelled as clinical.
7. Accessibility: largest text size, VoiceOver or TalkBack on the Today and Play buttons. Expected: readable, with no clipped buttons.

## Exit criteria
Every step passes on at least one iPhone and one Android, or the failure is logged with a severity. No severity-1 bugs (crash, payment error, data loss, medical claim) remain open at launch.
