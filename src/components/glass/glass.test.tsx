/** What the pieces promise to a keyboard and to a screen reader. */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import {
  Bell,
  BigButton,
  BottomBar,
  GlassRoot,
  GoalDots,
  ListenPill,
  Notice,
  Panel,
  RadioRows,
  Rows,
  Saying,
  Screen,
  Segments,
  Sheet,
  SkyHeader,
  Speech,
  SwitchRow,
  TextField,
  WeekDots,
  sceneAt,
} from ".";

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.scene;
  window.localStorage.clear();
});
const show = (ui: React.ReactNode) => render(<IntlEn>{ui}</IntlEn>);

test("the scope carries the person's choices and leaves the rest to the system", () => {
  const { container, rerender } = show(<GlassRoot>x</GlassRoot>);
  const root = () => container.firstElementChild as HTMLElement;
  expect(root().dataset).toMatchObject({ skin: "glass", text: "normal" });
  expect(root().dataset.scene).toBeUndefined();
  expect(root().dataset.transparency).toBeUndefined();
  rerender(
    <IntlEn>
      <GlassRoot text="xlarge" scene="night" transparency="off" motion="off">
        x
      </GlassRoot>
    </IntlEn>
  );
  expect(root().dataset).toMatchObject({
    text: "xlarge",
    scene: "night",
    transparency: "off",
    motion: "off",
  });
});

test("the landscape follows the hour: morning and day, a sunset, the night", () => {
  expect([2, 6, 11, 16, 18, 20, 23].map(sceneAt)).toEqual([
    "night",
    "morning",
    "morning",
    "morning",
    "sunset",
    "sunset",
    "night",
  ]);
});

test("a scope left alone is in the moment of the day, kept on the document", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 24, 18, 30));
    const view = show(<GlassRoot>x</GlassRoot>);
    // the scope itself carries nothing: the document's moment is the one it is in
    const scope = view.container.firstElementChild as HTMLElement;
    expect(scope.dataset.scene).toBeUndefined();
    expect(document.documentElement.dataset.scene).toBe("sunset");
    // the charts and the games read the document's appearance: it agrees
    expect(document.documentElement.dataset.theme).toBe("light");
    // a page left open follows the evening in
    vi.setSystemTime(new Date(2026, 11, 24, 21, 30));
    vi.advanceTimersByTime(5 * 60_000);
    expect(document.documentElement.dataset.scene).toBe("night");
    expect(document.documentElement.dataset.theme).toBe("dark");
    view.unmount();
  } finally {
    vi.useRealTimers();
  }
});

test("a scope given a moment holds it, and leaves the document alone", () => {
  show(<GlassRoot scene="sunset">x</GlassRoot>);
  expect(document.documentElement.dataset.scene).toBeUndefined();
});

test("a screen has one main region, its title and the bar beside it", () => {
  const { container } = show(
    <Screen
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
  // one landscape for every screen: none carries a sky of its own
  expect(container.querySelector(".g-backdrop")).toBeTruthy();
  expect(container.querySelector("[data-sky]")).toBeNull();
});

test("a page that asks for it shares its spare room between its parts, on a phone only", () => {
  show(
    <Screen spread>
      <p>one</p>
      <p>two</p>
    </Screen>
  );
  expect(screen.getByRole("main").className).toContain("g-spread");
  cleanup();
  show(<Screen>one</Screen>);
  expect(screen.getByRole("main").className).not.toContain("g-spread");
  // the rule: between the parts, and inside a container query for a phone's width
  const css = readFileSync(
    path.resolve(__dirname, "../../app/glass.css"),
    "utf8"
  );
  const rule =
    /@container g-screen \(max-width: (\d+)rem\) \{\s*\.g-spread \{([^}]*)\}/.exec(
      css
    );
  expect(rule?.[2]).toContain("justify-content: space-between");
  // narrower than the width at which the bar becomes a column
  expect(Number(rule?.[1])).toBeLessThan(60);
});

test("the closer spacing of the fullest pages is a phone's, and never a smaller text", () => {
  const css = readFileSync(
    path.resolve(__dirname, "../../app/glass.css"),
    "utf8"
  );
  const start = css.indexOf("@container g-screen (max-width: 30rem)");
  const phone = css.slice(start, css.indexOf("/* phones:", start));
  const rules = [...phone.matchAll(/\.g-fit[^{]*\{([^}]*)\}/g)].map(
    (m) => m[1]
  );
  expect(rules.length).toBeGreaterThan(0);
  // every `.g-fit` rule of the stylesheet is in there
  expect(css.match(/\.g-fit\b/g)).toHaveLength(
    phone.match(/\.g-fit\b/g)!.length
  );
  // room is found between things and around them; the four sizes are left alone
  for (const rule of rules)
    expect(rule).not.toMatch(/font-size|--g-(title|heading|body|small|scale)/);
});

test("nothing small is painted on the landscape: no dotted trail behind a page", () => {
  const { container } = show(
    <Screen bar={<BottomBar places={[]} />}>
      <SkyHeader title="Me" />
    </Screen>
  );
  const backdrop = container.querySelector(".g-backdrop")!;
  expect(backdrop.querySelectorAll("path, rect").length).toBeGreaterThan(3);
  expect(
    backdrop.querySelector("[stroke-dasharray], [class*=trail]")
  ).toBeNull();
  expect(backdrop.querySelector("[stroke]")).toBeNull();
  expect(backdrop.querySelector("circle, text, image")).toBeNull();
});

test("the one thing drawn on the hills is the goal: a small flag on the highest", () => {
  const { container } = show(
    <Screen>
      <SkyHeader title="Today" />
    </Screen>
  );
  const flags = container.querySelectorAll(".g-backdrop-flag");
  expect(flags).toHaveLength(1);
  // a pole and its cloth, and nothing else
  expect(flags[0].children).toHaveLength(2);
  expect(flags[0].querySelector(".g-flag-pole")).toBeTruthy();
  expect(flags[0].querySelector(".g-flag-cloth")).toBeTruthy();
  // the hills and the flag are all there is: three drawings and the sun
  expect(container.querySelector(".g-backdrop")!.children).toHaveLength(4);
});

test("what somebody says is in a balloon beside them, with their name for a listener", () => {
  const { container } = show(
    <Saying who="maria" pose="wave">
      How lovely to see you.
    </Saying>
  );
  const balloon = container.querySelector(".g-balloon")!;
  // not a panel: a balloon with a tail towards whoever speaks
  expect(balloon.classList.contains("g-panel")).toBe(false);
  expect(container.querySelector(".g-panel")).toBeNull();
  expect(balloon.querySelector(".g-balloon-tail")).toBeTruthy();
  expect(balloon.textContent).toBe("Maria: How lovely to see you.");
  // the whole figure stands beside it, not a face on a disc
  const figure = container.querySelector(".g-saying-figure svg")!;
  expect(Number(figure.getAttribute("height"))).toBe(180);
  expect(container.querySelector(".g-speech-face")).toBeNull();
  // a long sentence is said in the smaller size, a short one in the usual
  expect(balloon.querySelector("p")!.className).toContain("g-body");
  cleanup();
  const long = show(
    <Saying who="paolo" small side="left">
      A longer sentence about the app.
    </Saying>
  );
  expect(long.container.querySelector(".g-balloon p")!.className).toContain(
    "g-small"
  );
  expect(
    long.container.querySelector<HTMLElement>(".g-saying")!.dataset.side
  ).toBe("left");
});

test("the bell leads to what is new, and says in words when there is something", () => {
  show(
    <>
      <nav aria-label="quiet">
        <Bell href="/notices" label="Notifications" />
      </nav>
      <nav aria-label="news">
        <Bell href="/notices" label="Notifications" news="something new" />
      </nav>
    </>
  );
  const quiet = within(screen.getByRole("navigation", { name: "quiet" }));
  const bell = quiet.getByRole("link", { name: "Notifications" });
  expect(bell.getAttribute("href")).toBe("/notices");
  expect(bell.querySelector(".g-dot")).toBeNull();
  const news = within(screen.getByRole("navigation", { name: "news" }));
  const ringing = news.getByRole("link", {
    name: "Notifications, something new",
  });
  // the dot is for the eyes only: the words carry it for a screen reader
  expect(ringing.querySelector(".g-dot")?.getAttribute("aria-hidden")).toBe(
    "true"
  );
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
  // told by its mark and its words: the mark beside them, the words in the page's ink
  expect(note?.querySelector("svg[aria-hidden]")).toBeTruthy();
  expect(note?.getAttribute("style")).toBeNull();
  expect(note?.className).toContain("font-bold");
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
  // a problem's mark is the amber one, never a red; the rest wear the room's navy
  const mark = (role: string) =>
    screen.getByRole(role).querySelector<HTMLElement>("span")!.style.background;
  expect(mark("alert")).toBe("var(--g-warm)");
  expect(mark("status")).toBe("var(--g-active)");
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

test("a password can be shown while it is typed, and hidden again", () => {
  show(<TextField label="Password" type="password" />);
  const field = screen.getByLabelText<HTMLInputElement>("Password");
  expect(field.type).toBe("password");
  fireEvent.click(screen.getByRole("button", { name: "Show" }));
  expect(field.type).toBe("text");
  fireEvent.click(screen.getByRole("button", { name: "Hide" }));
  expect(field.type).toBe("password");
});
