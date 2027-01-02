/**
 * B9 part 2: skipped placeholders for the manual launch scripts in
 * docs/LAUNCH_TEST_SCRIPTS.md (LT-1 to LT-4). Every test is test.fixme, so CI
 * runs none of them; each one is turned on once its flow is stable on beta.
 * Headband steps must use the simulated headband (see docs/E2E.md).
 */
import { test } from "@playwright/test";

const scripts: Record<string, string[]> = {
  "LT-1 sign-up": [
    "register shows the wellness note and privacy link",
    "weak password is rejected in plain words",
    "register without research consent records core consent only",
    "verification link lands on onboarding",
    "companion choice persists across login",
    "repeated wrong password is rate limited without enumeration",
    "export then delete account",
  ],
  "LT-2 subscription": [
    "plan page shows prices, renewal, trial and cancellation before payment",
    "trial unlocks Premium features",
    "Stripe test checkout for Basic updates the plan",
    "upgrade to Premium explains proration",
    "cancel keeps access to period end",
    "declined test card leaves the plan unchanged",
  ],
  "LT-3 headband pairing (simulated)": [
    "Bluetooth unavailable shows a plain message",
    "headband not found shows help",
    "simulated headband pairs and reports its model",
    "poor fit blocks the session until fixed or skipped",
    "signal lost mid-check offers reconnect",
  ],
  "LT-4 first session": [
    "Today one-tap session starts the first chapter",
    "session without headband completes",
    "session with simulated headband shows feedback and disclaimer",
    "aborted session can resume",
    "finished session appears in statistics",
  ],
};

for (const [suite, steps] of Object.entries(scripts)) {
  test.describe(suite, () => {
    for (const step of steps) {
      test.fixme(step, async () => {});
    }
  });
}
