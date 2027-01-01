/**
 * A way back is a button, since where it leads depends on where the person came from
 * (`components/me/WayBack.tsx`). With nothing of the app behind them, as in a test, it
 * goes to its own address: press it and see.
 */
import { fireEvent, screen } from "@testing-library/react";
import { type Mock, expect } from "vitest";

export function leadsTo(push: Mock, name: string, href: string): void {
  push.mockClear();
  fireEvent.click(screen.getByRole("button", { name }));
  expect(push).toHaveBeenLastCalledWith(href);
  push.mockClear();
}
