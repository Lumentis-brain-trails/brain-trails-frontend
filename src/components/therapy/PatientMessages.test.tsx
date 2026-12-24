import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import { refusal, renderApp } from "@/test/person";
import { MessageSettingsCard } from "./MessageSettingsCard";
import { PatientMessages } from "./PatientMessages";

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  api: {
    get: (p: string) => get(p),
    post: (p: string, b?: unknown) => post(p, b),
    put: (p: string, b?: unknown) => put(p, b),
  },
}));

const m = en.therapy.messages;
const s = en.therapy.messageSettings;
const message = (over: Record<string, unknown>) => ({
  id: "1",
  subject_id: "s",
  author_id: null,
  author: null,
  side: "patient",
  body: "Hello",
  answered_at: null,
  created_at: "2026-12-10T10:00:00Z",
  ...over,
});

beforeEach(() => {
  get.mockReset();
  post.mockReset().mockResolvedValue({});
  put.mockReset();
});
afterEach(cleanup);

test("the thread says who wrote, and what still waits for an answer", async () => {
  get.mockResolvedValue([
    message({ id: "2", body: "Another question" }),
    message({ answered_at: "2026-12-10T12:00:00Z" }),
    message({ id: "0", side: "carer", author: "Anna Riva", body: "Welcome" }),
  ]);
  renderApp(<PatientMessages subjectId="s" canWrite />);
  expect(await screen.findByText("Another question")).toBeTruthy();
  expect(screen.getByText("Anna Riva")).toBeTruthy();
  expect(screen.getAllByText(m.waits)).toHaveLength(1);
  fireEvent.change(screen.getByLabelText(new RegExp(m.write)), {
    target: { value: " See you on Friday " },
  });
  fireEvent.click(screen.getByRole("button", { name: m.send }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("subjects/s/messages", {
      body: "See you on Friday",
    })
  );
});

test("each message carries its time as well as its date", async () => {
  get.mockResolvedValue([
    message({ id: "2", created_at: "2026-12-10T16:45:00Z" }),
    message({ created_at: "2026-12-10T09:05:00Z" }),
  ]);
  renderApp(<PatientMessages subjectId="s" canWrite />);
  await screen.findAllByText("Hello");
  const times = [...document.querySelectorAll("time")];
  expect(times.map((el) => el.getAttribute("datetime"))).toEqual([
    "2026-12-10T16:45:00Z",
    "2026-12-10T09:05:00Z",
  ]);
  // the hour is the reader's own zone's; the minutes are the same in most of them
  expect(times[0].textContent).toMatch(/\d{1,2}[:.]45/);
  expect(times[1].textContent).toMatch(/\d{1,2}[:.]05/);
  expect(times[0].textContent).toMatch(/2026/);
  // two messages of the same day no longer read the same
  expect(times[0].textContent).not.toBe(times[1].textContent);
});

test("a second conversation on the same day is refused in words, and the text stays", async () => {
  get.mockResolvedValue([]);
  post.mockRejectedValue(refusal(409, "one_message_a_day"));
  renderApp(<PatientMessages subjectId="s" canWrite />);
  expect(await screen.findByText(m.none)).toBeTruthy();
  const box = screen.getByLabelText(new RegExp(m.write)) as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: "Again" } });
  fireEvent.click(screen.getByRole("button", { name: m.send }));
  expect(await screen.findByText(en.errors.one_message_a_day)).toBeTruthy();
  expect(box.value).toBe("Again");
});

test("nobody to write to without an account", async () => {
  get.mockResolvedValue([]);
  renderApp(<PatientMessages subjectId="s" canWrite={false} />);
  expect(await screen.findByText(m.noAccount)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("an owner switches messages off and sets the days; a member only reads", async () => {
  get.mockResolvedValue({ enabled: true, reply_days: 3 });
  put.mockImplementation(async (_: string, body: unknown) => body);
  const view = renderApp(<MessageSettingsCard workspaceId="w" manager />);
  fireEvent.change(await screen.findByLabelText(new RegExp(s.days)), {
    target: { value: "5" },
  });
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith("workspaces/w/message-settings", {
      enabled: true,
      reply_days: 5,
    })
  );
  await waitFor(() =>
    expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(
      false
    )
  );
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() =>
    expect(put).toHaveBeenLastCalledWith("workspaces/w/message-settings", {
      enabled: false,
      reply_days: 5,
    })
  );
  // off: there are no days to choose
  await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
  view.unmount();

  renderApp(<MessageSettingsCard workspaceId="w" manager={false} />);
  expect(
    ((await screen.findByRole("checkbox")) as HTMLInputElement).disabled
  ).toBe(true);
});
