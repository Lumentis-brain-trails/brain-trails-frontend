/** What the pieces promise to a keyboard and to a screen reader. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import {
  BigButton,
  BottomBar,
  GlassRoot,
  GoalDots,
  ListenPill,
  Notice,
  Panel,
  RadioRows,
  Rows,
  Screen,
  Segments,
  Sheet,
  SkyHeader,
  Speech,
  SwitchRow,
  TextField,
  WeekDots,
  skyAt,
} from ".";

afterEach(cleanup);
const show = (ui: React.ReactNode) => render(<IntlEn>{ui}</IntlEn>);

test("the scope carries the person's choices and leaves the rest to the system", () => {
  const { container, rerender } = show(<GlassRoot>x</GlassRoot>);
  const root = () => container.firstElementChild as HTMLElement;
  expect(root().dataset).toMatchObject({ skin: "glass", text: "normal" });
  expect(root().dataset.light).toBeUndefined();
  expect(root().dataset.transparency).toBeUndefined();
  rerender(
    <IntlEn>
      <GlassRoot text="xlarge" light="evening" transparency="off" motion="off">
        x
      </GlassRoot>
    </IntlEn>
  );
  expect(root().dataset).toMatchObject({
    text: "xlarge",
    light: "evening",
    transparency: "off",
    motion: "off",
  });
});

test("the landscape follows the hour", () => {
  expect([2, 6, 11, 18, 20, 23].map(skyAt)).toEqual([
    "pine",
    "sun",
    "water",
    "coral",
    "violet",
    "pine",
  ]);
});

test("a screen has one main region, its title and the bar beside it", () => {
  const { container } = show(
    <Screen
      sky="leaf"
      bar={
        <BottomBar
          places={[
            { href: "/a", label: "Today", icon: "today", current: true },
            { href: "/b", label: "Me", icon: "me", news: "1 new message" },
          ]}
        />
      }
    >
      <SkyHeader title="Good morning" />
    </Screen>
  );
  expect(screen.getByRole("main")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Good morning"
  );
  expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Today" }).getAttribute("aria-current")
  ).toBe("page");
  expect(screen.getByRole("link", { name: /Me.*1 new message/ })).toBeTruthy();
  expect(container.querySelector(".g-backdrop")?.getAttribute("data-sky")).toBe(
    "leaf"
  );
});

test("nothing small is painted on the landscape: no dotted trail behind a page", () => {
  const { container } = show(
    <Screen sky="water" bar={<BottomBar places={[]} />}>
      <SkyHeader title="Me" />
    </Screen>
  );
  const backdrop = container.querySelector(".g-backdrop")!;
  expect(backdrop.querySelectorAll("path, rect").length).toBeGreaterThan(3);
  expect(
    backdrop.querySelector("[stroke-dasharray], [class*=trail]")
  ).toBeNull();
  expect(backdrop.querySelector("[stroke]")).toBeNull();
});

test("a button is a button, a link is a link, and off is off", () => {
  const go = vi.fn();
  show(
    <>
      <BigButton onClick={go}>Start</BigButton>
      <BigButton href="/games">Games</BigButton>
      <BigButton onClick={go} disabled>
        Later
      </BigButton>
      <ListenPill onClick={go} playing />
    </>
  );
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(go).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("link", { name: "Games" }).getAttribute("href")).toBe(
    "/games"
  );
});

test("each day of the week says its state in words", () => {
  show(
    <>
      <WeekDots
        label="This week"
        days={[
          { label: "Mon", state: "done" },
          { label: "Tue", state: "rest" },
          { label: "Wed", state: "done-today" },
        ]}
      />
      <GoalDots title="This week" done={1} total={3} />
    </>
  );
  const days = screen.getAllByRole("listitem").map((d) => d.textContent);
  expect(days).toEqual(["Mondone", "Tueday off", "Wedtoday, done"]);
  expect(screen.getByText("1 of 3 days")).toBeTruthy();
});

test("a choice, a list of people and a switch answer to their names", () => {
  function Form() {
    const [size, setSize] = useState<"a" | "b">("a");
    const [who, setWho] = useState<"x" | "y">("x");
    const [on, setOn] = useState(false);
    return (
      <>
        <Segments
          legend="Text size"
          value={size}
          onChange={setSize}
          options={[
            { value: "a", label: "Large" },
            { value: "b", label: "Larger" },
          ]}
        />
        <RadioRows
          legend="Company"
          value={who}
          onChange={setWho}
          options={[
            { value: "x", title: "Frank", text: "Witty" },
            { value: "y", title: "Rosa" },
          ]}
        />
        <Rows label="Settings">
          <SwitchRow
            title="Voices"
            hint="Read aloud"
            checked={on}
            onChange={setOn}
          />
        </Rows>
      </>
    );
  }
  show(<Form />);
  const checked = (name: string | RegExp, role = "radio") =>
    (screen.getByRole(role, { name }) as HTMLInputElement).checked;
  fireEvent.click(screen.getByRole("radio", { name: "Larger" }));
  fireEvent.click(screen.getByRole("radio", { name: "Rosa" }));
  fireEvent.click(screen.getByRole("switch", { name: "Voices" }));
  expect(checked("Larger")).toBe(true);
  expect(checked("Large")).toBe(false);
  expect(checked("Rosa")).toBe(true);
  expect(checked("Voices", "switch")).toBe(true);
  expect(screen.getByRole("group", { name: "Text size" })).toBeTruthy();
});

test("a wrong field says what to do, tied to the field", () => {
  show(<TextField label="Your name" hint="Any" error="Write your name." />);
  const field = screen.getByLabelText("Your name");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  const note = document.getElementById(field.getAttribute("aria-describedby")!);
  expect(note?.textContent).toBe("Write your name.");
});

test("a problem is announced, the rest waits its turn", () => {
  show(
    <>
      <Notice kind="problem" title="Not sent" />
      <Notice kind="done" title="Saved" />
    </>
  );
  expect(screen.getByRole("alert").textContent).toBe("Not sent");
  expect(screen.getByRole("status").textContent).toBe("Saved");
});

test("a sheet has a name and closes by its button, Escape and the outside", () => {
  const close = vi.fn();
  show(
    <Sheet title="Stop here?" onClose={close}>
      What you played is kept.
    </Sheet>
  );
  const dialog = screen.getByRole("dialog", { name: "Stop here?" });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  fireEvent.click(dialog);
  expect(close).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByText("What you played is kept."));
  expect(close).toHaveBeenCalledTimes(3);
});

test("somebody speaks with their name; a panel can be any element", () => {
  const { container } = show(
    <>
      <Speech who="laura">Let us go.</Speech>
      <Panel as="section" tone="sun" solid aria-label="Plan" />
    </>
  );
  expect(screen.getByText("Laura")).toBeTruthy();
  expect(screen.getByRole("region", { name: "Plan" }).dataset).toMatchObject({
    tone: "sun",
    solid: "true",
  });
  expect(container.querySelectorAll("svg[aria-hidden]")).toHaveLength(1);
});
