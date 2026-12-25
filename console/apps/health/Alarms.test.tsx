import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { IntlEn, IntlIt } from "@console/i18n/testing";
import { Alarms } from "./Alarms";
import type { Alarm } from "./lib/health";

const alarms = (over: Record<string, Partial<Alarm>> = {}): Alarm[] =>
  (
    [
      { key: "worker_stopped", on: false, value: 0, over: 3600 },
      { key: "queue_late", on: false, value: 0, over: 3600 },
      { key: "messages_not_leaving", on: false, value: 0, over: 0 },
    ] as Alarm[]
  ).map((a) => ({ ...a, ...over[a.key] }));

afterEach(cleanup);

test("all off is one quiet line, not an alert", () => {
  render(<Alarms alarms={alarms()} />, { wrapper: IntlEn });
  expect(screen.getByRole("status").textContent).toMatch(/Nothing needs you/);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("an alarm that is on says what happened, how much, and what to do", () => {
  render(
    <Alarms
      alarms={alarms({
        worker_stopped: { on: true, value: 5400 },
        messages_not_leaving: { on: true, value: 1 },
      })}
    />,
    { wrapper: IntlEn }
  );
  const items = within(screen.getByRole("alert")).getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(items[0].textContent).toContain("The worker has stopped");
  expect(items[0].textContent).toContain("90 minutes (limit 60)");
  expect(items[0].textContent).toContain("restart it");
  expect(items[1].textContent).toContain("1 message was refused");
  expect(screen.queryByText(/The queue is late/)).toBeNull();
});

test("a snapshot from before the alarms is not taken for a quiet one", () => {
  render(<Alarms />, { wrapper: IntlIt });
  expect(screen.getByRole("status").textContent).toMatch(/prima degli allarmi/);
});

test("an alarm this build does not know is still shown", () => {
  render(
    <Alarms alarms={[{ key: "disk_full", on: true, value: 1, over: 0 }]} />,
    { wrapper: IntlIt }
  );
  expect(screen.getByRole("alert").textContent).toContain("disk_full");
});
