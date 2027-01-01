import { afterEach, describe, expect, test, vi } from "vitest";
import {
  buildArchitectSubscriptionPrompt,
  buildCompassPipeline,
  callDirectLlm,
  loadLlmSettings,
  parseArchitectResponseJson,
  saveLlmSettings,
  type CompassGoal,
} from "./compass";
import { validateDag } from "./dag";

describe("Pipeline Compass & LLM/Jev Architect", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("every Compass goal and study design combination yields a valid runnable v2 DAG", () => {
    const goals: CompassGoal[] = [
      "oscillations",
      "connectivity",
      "erp",
      "foundation_decode",
      "topology",
      "longitudinal_lmm",
    ];
    for (const goal of goals) {
      const rec = buildCompassPipeline({
        goal,
        dataMode: goal === "oscillations" ? "stored_fast" : "raw_signal",
        design:
          goal === "longitudinal_lmm" ? "repeated_covariates" : "paired_ab",
        conditionA: "rest",
        conditionB: "task",
      });
      const issues = validateDag(
        rec.experiment.steps,
        rec.experiment.question?.kind ?? "explore"
      );
      expect(issues).toEqual([]);
      expect(rec.whySteps.length).toBeGreaterThanOrEqual(2);
    }
  });

  test("builds subscription prompts, parses fenced LLM JSON, and persists local Jev/BYOK settings", () => {
    const prompt = buildArchitectSubscriptionPrompt(
      "Compare wPLI alpha connectivity",
      "v2 schema",
      ["baseline", "gonogo"]
    );
    expect(prompt).toContain("Compare wPLI alpha connectivity");
    expect(prompt).toContain("baseline, gonogo");

    const rec = buildCompassPipeline({
      goal: "oscillations",
      dataMode: "stored_fast",
      design: "paired_ab",
    });
    const fenced =
      "Here is your pipeline:\n```json\n" +
      JSON.stringify({
        config: rec.experiment,
        rationale: [{ step_id: "spec", why: "Separates 1/f from alpha" }],
      }) +
      "\n```";
    const parsed = parseArchitectResponseJson(fenced);
    expect(parsed.config.steps.length).toBe(rec.experiment.steps.length);
    expect(parsed.rationale[0].step_id).toBe("spec");

    expect(() => parseArchitectResponseJson("no json here")).toThrow();

    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    saveLlmSettings(storage, {
      provider: "openai_compat",
      baseUrl: "http://localhost:8001/v1",
      apiKey: "",
      model: "jev-local-7b",
    });
    expect(loadLlmSettings(storage).model).toBe("jev-local-7b");
  });

  test("calls OpenAI-compatible local Jev, Anthropic, and Gemini endpoints directly from browser", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "Jev response" } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ type: "text", text: "Claude response" }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Gemini response" }] } }],
          }),
          { status: 200 }
        )
      );

    expect(
      await callDirectLlm(
        {
          provider: "openai_compat",
          baseUrl: "http://localhost:8001/v1/",
          apiKey: "tok",
          model: "jev-v1",
        },
        "sys",
        "usr"
      )
    ).toBe("Jev response");
    expect(spy.mock.calls[0][0]).toBe(
      "http://localhost:8001/v1/chat/completions"
    );

    expect(
      await callDirectLlm(
        { provider: "anthropic", baseUrl: "", apiKey: "sk-ant", model: "" },
        "sys",
        "usr"
      )
    ).toBe("Claude response");

    expect(
      await callDirectLlm(
        { provider: "gemini", baseUrl: "", apiKey: "gem-key", model: "" },
        "sys",
        "usr"
      )
    ).toBe("Gemini response");
  });
});
