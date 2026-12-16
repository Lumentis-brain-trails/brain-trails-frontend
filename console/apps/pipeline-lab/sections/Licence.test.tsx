import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { IntlEn } from "@console/i18n/testing";
import { Licence } from "./RunView";

afterEach(cleanup);

test("a run shows the licence it inherited, strictest terms first", () => {
  render(
    <IntlEn>
      <Licence
        licence={{
          summary: "non-commercial",
          licences: ["CC-BY-NC-4.0", "REVE-RUL-1.0"],
          commercial: false,
          share_derivatives: true,
          attribution: ["ubm-base", "reve-base"],
          restrictions: ["non-commercial use only, derivatives included"],
          notes: ["out of scope per Meta: clinical diagnosis"],
        }}
      />
    </IntlEn>
  );
  expect(screen.getByText("Non-commercial only")).toBeTruthy();
  expect(screen.getByText("CC-BY-NC-4.0, REVE-RUL-1.0")).toBeTruthy();
  expect(screen.getByText("not allowed")).toBeTruthy();
  expect(
    screen.getByText("out of scope per Meta: clinical diagnosis")
  ).toBeTruthy();
});
