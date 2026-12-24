import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { IntlEn } from "@/i18n/testing";
import { api } from "@/lib/api";
import { makePerson } from "@/lib/landscape.fixture";
import { PatientMap } from "./PatientMap";
import { TechnicalMap } from "./TechnicalMap";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));
vi.mock("./MapRelief", () => ({ MapRelief: () => <p>relief</p> }));

const person = makePerson({ sessions: 6, n: 40 });
let version = 7;
let asked: string[];

function answer(path: string): unknown {
  const url = new URL(path, "http://x/");
  const since = url.searchParams.get("since");
  const until = url.searchParams.get("until");
  if (url.pathname === "/config") return { features: { technical_map: true } };
  if (url.pathname.endsWith("/sessions")) return person.sessions;
  if (url.pathname.endsWith("/period"))
    return { ...person.period(since, until), version };
  if (url.pathname.endsWith("/layers"))
    return { ...person.layers(since, until), version };
  if (url.pathname.endsWith("/signal"))
    return person.signal("rec-6", Number(url.searchParams.get("start")), 15);
  if (url.pathname.endsWith("/landscape")) return person.landscape;
  throw new Error(path);
}

beforeEach(() => {
  version = 7;
  asked = [];
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    asked.push(path);
    return answer(path);
  });
});
afterEach(cleanup);

const show = (children: React.ReactNode) =>
  render(
    <IntlEn>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        {children}
      </QueryClientProvider>
    </IntlEn>
  );

test("the time spent, with its caption and a legend with its unit", async () => {
  show(<TechnicalMap subjectId="p1" />);
  await screen.findByRole("img", { name: /Time spent around each place/ });
  expect(
    screen.getByText(
      /6 sessions, 58 good minutes\.|6 sessions, .* good minutes/
    )
  ).toBeTruthy();
  expect(screen.getByText(/Drawing 3 of the map, .*2026/)).toBeTruthy();
  expect(screen.getByText(/Fewer than 20 seconds of signal/)).toBeTruthy();
  expect(screen.getAllByText("1%").length).toBeGreaterThan(0);
  expect(asked.some((path) => path.includes("/layers"))).toBe(false);
});

test("one layer at a time, each with what it needs", async () => {
  show(<TechnicalMap subjectId="p1" />);
  await screen.findByRole("img", { name: /Time spent/ });
  fireEvent.click(screen.getByRole("radio", { name: "Band power" }));
  await screen.findByRole("img", { name: /Alpha/ });
  fireEvent.change(screen.getByLabelText("Band"), {
    target: { value: "theta" },
  });
  await screen.findByRole("img", { name: /Theta/ });
  fireEvent.click(screen.getByRole("radio", { name: "Score of the round" }));
  await screen.findByRole("img", { name: /accuracy of the rounds/ });
  fireEvent.change(screen.getByLabelText("Round and score"), {
    target: { value: "rt_ms:Il banco" },
  });
  await screen.findByRole("img", { name: /median response time/ });
  expect(screen.getAllByText(/\d+ ms/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("radio", { name: "Game" }));
  await screen.findByRole("img", { name: /being done/ });
  expect(screen.getAllByText("Il banco").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("img", { name: /Map seen/ })).toHaveLength(1);
});

test("two periods: two plates, one legend, dates that can be moved", async () => {
  show(<TechnicalMap subjectId="p1" />);
  fireEvent.click(await screen.findByRole("radio", { name: "Two periods" }));
  await waitFor(() =>
    expect(screen.getAllByRole("img", { name: /Map seen/ })).toHaveLength(2)
  );
  expect(screen.getAllByText(/3 sessions/)).toHaveLength(2);
  expect(screen.getAllByText(/Fewer than/)).toHaveLength(1);
  expect(screen.getByText(/one scale/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Period 1, first day"), {
    target: { value: "2020-01-01" },
  });
  fireEvent.change(screen.getByLabelText("Period 1, last day"), {
    target: { value: "2020-01-02" },
  });
  await screen.findByText("No session in these days.");
});

test("an answer on another drawing asks for the map again and shows no plate", async () => {
  version = 8;
  show(<TechnicalMap subjectId="p1" />);
  await screen.findByText(/has just been redrawn/);
  expect(screen.queryByRole("img", { name: /Map seen/ })).toBeNull();
  await waitFor(() =>
    expect(
      asked.filter((path) => path.endsWith("/landscape")).length
    ).toBeGreaterThan(1)
  );
});

test("a session's trail and the second of signal behind a point", async () => {
  show(<TechnicalMap subjectId="p1" />);
  fireEvent.change(await screen.findByLabelText("One session's trail"), {
    target: { value: "rec-6" },
  });
  await screen.findByRole("img", { name: /Signal of the four/ });
  expect(screen.getByTestId("cursor")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider"), { target: { value: "120" } });
  await screen.findByText("Second 120 of the recording");
  // a touch on the plate goes to the nearest window
  const plate = screen.getByRole("img", { name: /Map seen/ });
  const trail = person.landscape.trails!["rec-6"];
  const [x0, x1, y0, y1] = person.landscape.bounds;
  plate.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 600, height: 520 }) as DOMRect;
  fireEvent.pointerDown(plate, {
    clientX: ((trail.x[30] - x0) / (x1 - x0)) * 600,
    clientY: ((y1 - trail.y[30]) / (y1 - y0)) * 520,
  });
  await waitFor(() =>
    expect(screen.queryByText("Second 120 of the recording")).toBeNull()
  );
  expect(screen.getByText(/^Here: /)).toBeTruthy();
});

test("3D is one tap away", async () => {
  show(<TechnicalMap subjectId="p1" />);
  await screen.findByRole("img", { name: /Map seen/ });
  fireEvent.click(screen.getByRole("radio", { name: "3D" }));
  expect(await screen.findByText("relief")).toBeTruthy();
});

test("without the flag the page keeps what it had", async () => {
  vi.mocked(api.get).mockResolvedValue({ features: { technical_map: false } });
  show(<PatientMap subjectId="p1" workspaceId="w1" fallback={<p>before</p>} />);
  expect(await screen.findByText("before")).toBeTruthy();
  cleanup();
  vi.mocked(api.get).mockImplementation(async (path: string) => answer(path));
  show(<PatientMap subjectId="p1" workspaceId="w1" fallback={<p>before</p>} />);
  expect(await screen.findByText("The person's map")).toBeTruthy();
});
