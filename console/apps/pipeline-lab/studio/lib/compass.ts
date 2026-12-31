/**
 * Guided Pipeline Compass ("Navigate the chaos") and Client-Side LLM / Local Jev Architect (OPS-0009).
 *
 * Security invariant: user BYOK API keys and local server URLs (e.g., a self-hosted Jev,
 * vLLM, or Ollama endpoint) live exclusively in browser `localStorage` and connect directly
 * from the browser to the user's chosen LLM endpoint — never passing through `bt-ops`.
 */
import type { BrainstormOut, LabGraphExperiment } from "./types";
import { createStep, validateDag } from "./dag";

export type CompassGoal =
  | "oscillations"
  | "connectivity"
  | "erp"
  | "foundation_decode"
  | "topology"
  | "longitudinal_lmm";

export type CompassDataMode = "stored_fast" | "raw_signal";

export type CompassDesign =
  "paired_ab" | "multi_condition" | "repeated_covariates";

export interface CompassAnswers {
  goal: CompassGoal;
  dataMode: CompassDataMode;
  design: CompassDesign;
  conditionA?: string;
  conditionB?: string;
}

export interface CompassRecommendation {
  experiment: LabGraphExperiment;
  summary: string;
  whySteps: { stepId: string; title: string; reason: string }[];
  caveats: string[];
}

/**
 * Deterministic 3-question decision tree recommending a publication-grade EEG pipeline
 * with step-by-step beginner explanations and methodological caveats.
 */
export function buildCompassPipeline(
  answers: CompassAnswers
): CompassRecommendation {
  const condA = answers.conditionA?.trim() || "baseline";
  const condB = answers.conditionB?.trim() || "gonogo";
  const isAb =
    answers.design === "paired_ab" || answers.goal === "foundation_decode";

  const question: LabGraphExperiment["question"] = isAb
    ? {
        kind: "ab",
        label: "block_kind",
        a: condA,
        b: condB,
        min_days: 5,
        max_days: 30,
      }
    : {
        kind: "explore",
        label: answers.goal === "erp" ? "trial" : "block_kind",
        min_days: 5,
        max_days: 30,
      };

  const steps: LabGraphExperiment["steps"] = [];
  const whySteps: { stepId: string; title: string; reason: string }[] = [];
  const caveats: string[] = [];

  // Connectivity and ERP inherently require continuous microvolt waveforms
  const needsSignal =
    answers.dataMode === "raw_signal" ||
    answers.goal === "connectivity" ||
    answers.goal === "erp";

  let featureSourceId = "";

  if (needsSignal) {
    steps.push({
      id: "prep",
      kind: "preprocess",
      low_hz: answers.goal === "erp" ? 0.5 : 1.0,
      high_hz: 45.0,
      notch_hz: "both",
      reference: "native",
      blink_correction: true,
      asr: answers.goal !== "erp",
      asr_cutoff: 12.0,
      reject_flags: ["contact", "gap"],
    });
    whySteps.push({
      stepId: "prep",
      title: "Zero-Phase Signal Preprocessing",
      reason:
        answers.goal === "erp"
          ? "Uses a gentle 0.5-45 Hz bandpass without ASR burst warping so frontal N2/ERN waveform latencies remain undistorted."
          : "Applies 50/60 Hz mains notch, 1-45 Hz zero-phase Butterworth filtering, and stereotypic frontal blink template subtraction.",
    });
  } else if (
    answers.goal === "foundation_decode" ||
    answers.goal === "topology"
  ) {
    steps.push({
      id: "enc",
      kind: "encode",
      model: "petrus",
      ...(answers.goal === "foundation_decode"
        ? { sweep: { model: ["petrus", "band_power", "labram-base"] } }
        : {}),
    });
    steps.push({
      id: "gate",
      kind: "quality_gate",
      input: "enc",
      reject: [
        "contact",
        "gap",
        "eye_movement",
        "muscle_jaw",
        "muscle_forehead",
        "motion",
      ],
    });
    featureSourceId = "gate";
    whySteps.push(
      {
        stepId: "enc",
        title: "Pretrained Brain Foundation Model Encoding",
        reason:
          answers.goal === "foundation_decode"
            ? "Sweeps Petrus/REVE foundation embeddings against classical band power and LaBraM in one run."
            : "Loads Petrus/REVE neural embeddings so topological Ball Mapper operates on rich state representations.",
      },
      {
        stepId: "gate",
        title: "Window Artefact Quality Gate",
        reason:
          "Masks 4-second windows contaminated by contact dropouts, jaw clenching, or head motion before fitting.",
      }
    );
  } else {
    steps.push({ id: "bands", kind: "encode", model: "band_power" });
    steps.push({
      id: "gate",
      kind: "quality_gate",
      input: "bands",
      reject: [
        "contact",
        "gap",
        "eye_movement",
        "muscle_jaw",
        "muscle_forehead",
        "motion",
      ],
    });
    featureSourceId = "gate";
    whySteps.push(
      {
        stepId: "bands",
        title: "Stored Log Band-Power Table",
        reason:
          "Reads precomputed 5-band x 4-channel spectra from S3 so cohorts of thousands of windows run in seconds.",
      },
      {
        stepId: "gate",
        title: "Window Artefact Quality Gate",
        reason:
          "Excludes EMG muscle and electrode-contact artefacts that otherwise inflate beta/gamma and tilt 1/f slope.",
      }
    );
  }

  const measureSources: string[] = [];

  if (answers.goal === "oscillations" || answers.goal === "longitudinal_lmm") {
    const inp = needsSignal ? "prep" : featureSourceId;
    steps.push({ id: "spec", kind: "spectral_neuro", input: inp });
    measureSources.push("spec");
    whySteps.push({
      stepId: "spec",
      title: "Spectral Parameterization (1/f, iAPF & FAA)",
      reason:
        "Separates narrowband oscillations from broadband 1/f aperiodic slope (Donoghue et al., 2020) and computes Frontal Alpha Asymmetry + 4-sensor Muse scalp maps.",
    });
    caveats.push(
      "Always inspect whether an alpha band difference survives alongside aperiodic_exponent: a steeper 1/f slope can mimic low-frequency power increases."
    );
  } else if (answers.goal === "connectivity") {
    steps.push({
      id: "conn",
      kind: "connectivity",
      input: "prep",
      metric: "wpli",
      bands: ["theta", "alpha", "beta"],
    });
    measureSources.push("conn");
    whySteps.push({
      stepId: "conn",
      title: "Weighted Phase Lag Index (wPLI)",
      reason:
        "Quantifies true non-zero-lag inter-electrode phase synchrony across all 6 Muse pairs while suppressing zero-lag volume conduction (Vinck et al., 2011).",
    });
    caveats.push(
      "Prefer wPLI over PLV or Coherence on 4-channel dry headbands because shared Fpz reference fluctuations create artificial zero-lag synchrony."
    );
  } else if (answers.goal === "erp") {
    steps.push({
      id: "erp",
      kind: "erp",
      input: "prep",
      event_type: "stimulus",
      tmin_ms: -200,
      tmax_ms: 800,
      win_start_ms: 200,
      win_end_ms: 350,
      polarity: "negative",
      reject_uv: 120,
    });
    measureSources.push("erp");
    whySteps.push({
      stepId: "erp",
      title: "Frontal N2 / ERN Trial Epoching",
      reason:
        "Time-locks [-200, 800] ms epochs to stimulus markers with [-200, 0] ms baseline subtraction and 120 uV peak-to-peak rejection over AF7/AF8.",
    });
    caveats.push(
      "Muse lacks a parietal midline Pz electrode: report frontal N2/ERN (200-350 ms) over AF7/AF8 rather than claiming classical parietal P300."
    );
  } else if (answers.goal === "topology") {
    const inp = needsSignal ? "spec" : featureSourceId;
    if (needsSignal) {
      steps.push({ id: "spec", kind: "spectral_neuro", input: "prep" });
    }
    steps.push(
      {
        id: "red",
        kind: "reduce",
        input: inp,
        scope: "person",
        variance: 0.9,
        method: "pca",
        perplexity: 30,
      },
      {
        id: "map",
        kind: "graph",
        input: "red",
        method: "cknn",
        epsilon: null,
        delta: null,
        k: 12,
        scale: 1.0,
        delta_from: "nodes",
        k_scope: "recording",
        k_per_windows: 480,
        density_power: 1.0,
      },
      {
        id: "nm",
        kind: "neurometrics",
        input: "map",
        measures: [
          "entropy",
          "recurrence",
          "diameter",
          "stretching",
          "occupancy_entropy",
          "surprisal",
        ],
        fit: "full",
      }
    );
    measureSources.push("nm");
    whySteps.push(
      {
        stepId: "red",
        title: "Person-Scoped PCA Standardization",
        reason:
          "Centers each participant's state cloud individually so trait baseline offsets do not dominate state geometry.",
      },
      {
        stepId: "map",
        title: "CkNN Topological State Graph",
        reason:
          "Builds a density-adaptive Continuous k-Nearest Neighbours Ball Mapper cover over the reduced state space.",
      },
      {
        stepId: "nm",
        title: "Markov State Dynamics (NeuroMetrics)",
        reason:
          "Measures transition entropy, recurrence, diameter, stretching, and held-out surprisal per block.",
      }
    );
  } else if (answers.goal === "foundation_decode") {
    const inp = needsSignal ? "spec" : featureSourceId;
    if (needsSignal) {
      steps.push({ id: "spec", kind: "spectral_neuro", input: "prep" });
    }
    steps.push({
      id: "clf",
      kind: "classify",
      input: inp,
      classifier: "logistic",
      validation: ["new_person", "personalized"],
    });
    whySteps.push({
      stepId: "clf",
      title: "Leak-Free Group-CV & Personalized Decoding",
      reason:
        "Evaluates out-of-subject generalization (StratifiedGroupKFold) and within-person future-session transfer alongside block-shuffled and time-only null checks.",
    });
    caveats.push(
      "Verify that clf.auc_shuffled_new_person stays near 0.50 and clf.auc_time_only_new_person stays well below your neural AUC to rule out block-order confounds."
    );
  }

  // Inferential layer tailored to the researcher's study design
  if (measureSources.length > 0) {
    steps.push({
      id: "stats",
      kind: "stats",
      input: measureSources,
      test: answers.design === "multi_condition" ? "rm_anova" : "auto",
      correction: "fdr_bh",
      alpha: 0.05,
      permutations: 2000,
    });
    whySteps.push({
      stepId: "stats",
      title: "Person-Aggregated Hypothesis Testing + FDR",
      reason:
        "Collapses repeated blocks within each participant before testing (preventing pseudoreplication), checks Shapiro-Wilk normality, and applies Benjamini-Hochberg FDR.",
    });

    if (
      answers.design === "repeated_covariates" ||
      answers.goal === "longitudinal_lmm"
    ) {
      steps.push({
        id: "lmm",
        kind: "mixed_model",
        input: measureSources,
        include_session: true,
        covariates: ["sleep", "fatigue", "stress", "focus"],
        correlation: "partial",
      });
      whySteps.push({
        stepId: "lmm",
        title: "Profiled-REML Linear Mixed Model & Partial Correlations",
        reason:
          "Fits measure ~ condition + session + covariates + (1 | person) so unbalanced multi-session subjects and pre-session sleep/fatigue ratings are modeled cleanly.",
      });
    }
  }

  const titles: Record<CompassGoal, string> = {
    oscillations: "Oscillatory Power, 1/f Slope & Frontal Alpha Asymmetry",
    connectivity: "Inter-Electrode wPLI Phase Synchrony Study",
    erp: "Event-Related Potential (Frontal N2 / ERN) Study",
    foundation_decode: "Brain Foundation Model vs Classical Decoding Benchmark",
    topology: "Topological State-Space Dynamics (CkNN Ball Mapper)",
    longitudinal_lmm: "Multi-Session Longitudinal Mixed-Effects EEG Study",
  };

  return {
    experiment: {
      version: 2,
      title: titles[answers.goal],
      project: "compass",
      unit: "recording_block",
      question,
      filters: { research_consent_only: true, max_recordings: 50 },
      steps,
    },
    summary: `Assembled a ${steps.length}-step validated pipeline tailored for ${titles[answers.goal].toLowerCase()}.`,
    whySteps,
    caveats,
  };
}

// --- Client-Side BYOK / Local Jev Server & Personal Subscription Helpers ---

export type LlmProvider =
  | "openai_compat" // Self-hosted Jev / Ollama / vLLM / LM Studio / OpenRouter / OpenAI
  | "anthropic"
  | "gemini";

export interface LocalLlmSettings {
  provider: LlmProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const LLM_SETTINGS_STORAGE_KEY = "bt-research-llm-settings-v1";

export const DEFAULT_LLM_SETTINGS: LocalLlmSettings = {
  provider: "openai_compat",
  baseUrl: "http://localhost:8001/v1",
  apiKey: "",
  model: "jev-eeg-architect",
};

/** Read browser-only BYOK / local Jev LLM configuration (never transmitted to `bt-ops`). */
export function loadLlmSettings(
  storage: Pick<Storage, "getItem"> | undefined
): LocalLlmSettings {
  try {
    const raw = storage?.getItem(LLM_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LocalLlmSettings>;
    return {
      provider: parsed.provider ?? DEFAULT_LLM_SETTINGS.provider,
      baseUrl: parsed.baseUrl ?? DEFAULT_LLM_SETTINGS.baseUrl,
      apiKey: parsed.apiKey ?? "",
      model: parsed.model ?? DEFAULT_LLM_SETTINGS.model,
    };
  } catch {
    return DEFAULT_LLM_SETTINGS;
  }
}

/** Save BYOK / local Jev LLM configuration in browser `localStorage` only. */
export function saveLlmSettings(
  storage: Pick<Storage, "setItem"> | undefined,
  settings: LocalLlmSettings
): void {
  try {
    storage?.setItem(LLM_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore private-mode storage restrictions.
  }
}

/** Web subscription deep-links for zero-API-cost personal Claude / ChatGPT / Gemini usage. */
export const SUBSCRIPTION_WEB_TARGETS = [
  { id: "claude", name: "Claude (Pro / Max)", url: "https://claude.ai/new" },
  { id: "chatgpt", name: "ChatGPT (Plus / Pro)", url: "https://chatgpt.com/" },
  { id: "gemini", name: "Google Gemini", url: "https://gemini.google.com/app" },
] as const;

/** Build a schema-locked prompt so a personal web LLM subscription outputs a valid Pipeline DAG JSON. */
export function buildArchitectSubscriptionPrompt(
  goal: string,
  schemaHint: string,
  availableBlockKinds: readonly string[] = []
): string {
  const blocksNote =
    availableBlockKinds.length > 0
      ? `Available protocol block kinds in this cohort: ${availableBlockKinds.join(", ")}.`
      : "Default condition block kinds: baseline, gonogo.";
  return [
    "You are an expert EEG Neuroscience Pipeline Architect for Brain Trails Research Platform.",
    `Study goal: "${goal.trim()}"`,
    blocksNote,
    "",
    "Output ONLY a single JSON object (no commentary outside ```json ... ```) with keys:",
    '1. "config": a valid LabGraphExperimentIn v2 pipeline DAG.',
    '2. "rationale": an array of { "step_id": string, "why": string } explaining each step for a beginner.',
    "",
    `Schema contract: ${schemaHint}`,
  ].join("\n");
}

/** Extract and validate a `LabGraphExperiment` from pasted LLM text or fenced JSON. */
export function parseArchitectResponseJson(rawText: string): {
  config: LabGraphExperiment;
  rationale: { step_id: string; why: string }[];
} {
  const trimmed = rawText.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("No JSON object found in the response.");
  }
  const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as {
    config?: LabGraphExperiment;
    rationale?: { step_id?: string; why?: string }[];
    version?: number;
    steps?: LabGraphExperiment["steps"];
  };
  const cfg = (
    parsed.config && parsed.config.version === 2 ? parsed.config : parsed
  ) as LabGraphExperiment;
  if (
    cfg.version !== 2 ||
    !Array.isArray(cfg.steps) ||
    cfg.steps.length === 0
  ) {
    throw new Error("JSON does not contain a version 2 pipeline with steps.");
  }
  const issues = validateDag(cfg.steps, cfg.question?.kind ?? "explore");
  if (issues.length > 0) {
    throw new Error(`Invalid DAG: ${issues[0].detail}`);
  }
  const rationale = Array.isArray(parsed.rationale)
    ? parsed.rationale.map((r) => ({
        step_id: String(r.step_id ?? ""),
        why: String(r.why ?? ""),
      }))
    : [];
  return { config: cfg, rationale };
}

/**
 * Call a user-configured BYOK endpoint or self-hosted local OpenAI-compatible server
 * (such as **Jev**, vLLM, Ollama, or OpenRouter) directly from the browser.
 */
export async function callDirectLlm(
  settings: LocalLlmSettings,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  if (settings.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: settings.model || "claude-sonnet-4-20250514",
        max_tokens: 2400,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const data = (await res.json()) as {
      content?: { type?: string; text?: string }[];
    };
    return data.content?.find((c) => c.type === "text")?.text?.trim() ?? "";
  }

  if (settings.provider === "gemini") {
    const model = encodeURIComponent(settings.model || "gemini-2.5-flash");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
  }

  // OpenAI-compatible (Self-hosted Jev / Ollama / vLLM / OpenAI / OpenRouter)
  const cleanBase = (settings.baseUrl || "https://api.openai.com/v1").replace(
    /\/+$/,
    ""
  );
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  const res = await fetch(`${cleanBase}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: settings.model || "jev-eeg-architect",
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM endpoint HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content?.trim() ?? "";
}

export interface GuidedBrainstormCopy {
  welcome: string;
  askDataMode: string;
  askDesign: string;
  readyReply: string;
  refineRaw: string;
  refineStored: string;
  refineCovariates: string;
  refinePaired: string;
  goals: Record<CompassGoal, string>;
  dataModes: Record<CompassDataMode, string>;
  designs: Record<CompassDesign, string>;
}

/**
 * Client-side localized Guided Co-Pilot fallback.
 *
 * Ensures "Start an experiment" works instantaneously in both English and Italian even
 * when `bt-ops` is pinned to an older `beta` build without `/ops/v1/lab/brainstorm` (OPS-0005)
 * or when `ANTHROPIC_API_KEY` is not configured on the server.
 */
export function guidedBrainstormTurn(
  messages: readonly { role: "user" | "assistant"; content: string }[],
  availableBlockKinds: readonly string[],
  copy: GuidedBrainstormCopy
): BrainstormOut {
  const condA = availableBlockKinds[0] ?? "baseline";
  const condB = availableBlockKinds[1] ?? "gonogo";
  const userMsgs = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content.trim())
    .filter(Boolean);

  if (userMsgs.length === 0) {
    return {
      reply: copy.welcome,
      options: (Object.keys(copy.goals) as CompassGoal[]).map((k) => ({
        label: copy.goals[k],
        value: copy.goals[k],
      })),
      proposed_experiment: null,
      rationale: [],
      ready: false,
      provider: "guided",
    };
  }

  let goal: CompassGoal | null = null;
  let dataMode: CompassDataMode | null = null;
  let design: CompassDesign | null = null;

  for (const raw of userMsgs) {
    const lower = raw.toLowerCase();
    // Exact button matches first
    for (const [k, label] of Object.entries(copy.goals) as [
      CompassGoal,
      string,
    ][]) {
      if (raw === label) goal = k;
    }
    for (const [k, label] of Object.entries(copy.dataModes) as [
      CompassDataMode,
      string,
    ][]) {
      if (raw === label) dataMode = k;
    }
    for (const [k, label] of Object.entries(copy.designs) as [
      CompassDesign,
      string,
    ][]) {
      if (raw === label) design = k;
    }
    if (raw === copy.refineRaw) dataMode = "raw_signal";
    if (raw === copy.refineStored) dataMode = "stored_fast";
    if (raw === copy.refineCovariates) design = "repeated_covariates";
    if (raw === copy.refinePaired) design = "paired_ab";

    // Bilingual EN/IT free-text keyword inference
    if (!goal) {
      if (/\b(erp|n2|ern|p300)\b|potenzial|epoc/.test(lower)) goal = "erp";
      else if (/connect|connettiv|sincron|wpli|plv|phase|fase/.test(lower))
        goal = "connectivity";
      else if (
        /foundation|modelli di base|reve|petrus|luna|labram|decod/.test(lower)
      )
        goal = "foundation_decode";
      else if (/topolog|landscape|paesaggio|ball mapper|dinam/.test(lower))
        goal = "topology";
      else if (/longitudinal|covariat|misti|mixed|sonno|sleep/.test(lower))
        goal = "longitudinal_lmm";
      else if (
        /oscill|alpha|alfa|theta|beta|1\/f|band|spettro|riposo|rest/.test(lower)
      )
        goal = "oscillations";
    }
    if (/\braw\b|grezz|filtro|filter|pulizia|microvolt/.test(lower))
      dataMode = "raw_signal";
    else if (/stored|salvat|precomput|veloc|\bfast\b/.test(lower))
      dataMode = "stored_fast";

    if (
      /covariat|longitudinal|sessioni ripetute|misti|mixed|sonno|sleep/.test(
        lower
      )
    )
      design = "repeated_covariates";
    else if (/multi|several|più condizioni|explore|esplora/.test(lower))
      design = "multi_condition";
    else if (
      /\bvs\b|contro|two|due condizioni|confront|compare|paired/.test(lower)
    )
      design = "paired_ab";
  }

  const resolvedGoal: CompassGoal = goal ?? "oscillations";
  if (resolvedGoal === "erp" || resolvedGoal === "connectivity") {
    dataMode = "raw_signal";
  }

  if (!dataMode && userMsgs.length < 3) {
    return {
      reply: copy.askDataMode,
      options: (Object.keys(copy.dataModes) as CompassDataMode[]).map((k) => ({
        label: copy.dataModes[k],
        value: copy.dataModes[k],
      })),
      proposed_experiment: null,
      rationale: [],
      ready: false,
      provider: "guided",
    };
  }

  const resolvedDataMode: CompassDataMode = dataMode ?? "stored_fast";

  if (!design && userMsgs.length < 3) {
    return {
      reply: copy.askDesign,
      options: (Object.keys(copy.designs) as CompassDesign[]).map((k) => ({
        label: copy.designs[k],
        value: copy.designs[k],
      })),
      proposed_experiment: null,
      rationale: [],
      ready: false,
      provider: "guided",
    };
  }

  const resolvedDesign: CompassDesign = design ?? "paired_ab";
  const rec = buildCompassPipeline({
    goal: resolvedGoal,
    dataMode: resolvedDataMode,
    design: resolvedDesign,
    conditionA: condA,
    conditionB: condB,
  });

  const refineOptions: { label: string; value: string }[] = [];
  if (resolvedGoal !== "erp" && resolvedGoal !== "connectivity") {
    const toggleMode =
      resolvedDataMode === "stored_fast" ? copy.refineRaw : copy.refineStored;
    refineOptions.push({ label: toggleMode, value: toggleMode });
  }
  const toggleDesign =
    resolvedDesign === "repeated_covariates"
      ? copy.refinePaired
      : copy.refineCovariates;
  refineOptions.push({ label: toggleDesign, value: toggleDesign });

  return {
    reply: copy.readyReply,
    options: refineOptions,
    proposed_experiment: rec.experiment as unknown as Record<string, unknown>,
    rationale: rec.whySteps.map((w) => ({
      step_id: w.stepId,
      why: w.reason,
    })),
    ready: true,
    provider: "guided",
  };
}

// --- Progressive Human-Goal -> Analytical Strategy -> Fine Variation Funnel ---

export type HumanGoalId =
  "compare_tasks" | "predict_recognition" | "track_change" | "discover_states";

export type FunnelStrategyId =
  | "rhythms_attention"
  | "ml_recognition"
  | "event_erp"
  | "region_sync"
  | "linear_interpretable"
  | "nonlinear_ensemble"
  | "foundation_heads"
  | "mixed_covariates"
  | "landscape_drift"
  | "state_dwell"
  | "retest_fingerprint";

export const STRATEGIES_BY_GOAL: Record<
  HumanGoalId,
  readonly FunnelStrategyId[]
> = {
  compare_tasks: [
    "rhythms_attention",
    "ml_recognition",
    "event_erp",
    "region_sync",
  ],
  predict_recognition: [
    "linear_interpretable",
    "nonlinear_ensemble",
    "foundation_heads",
  ],
  track_change: ["mixed_covariates", "landscape_drift"],
  discover_states: ["state_dwell", "retest_fingerprint"],
};

export interface FunnelChoices {
  goal: HumanGoalId;
  strategy: FunnelStrategyId;
  conditionA: string;
  conditionB: string;
  rawSignal: boolean;
  controlConfounders: boolean;
}

/**
 * Assemble a tailored `LabGraphExperiment` from progressive human-centered choices:
 * Coarse human goal -> specific analytical strategy -> fine experimental variations.
 */
export function buildGoalFunnelPipeline(
  choices: FunnelChoices
): LabGraphExperiment {
  const condA = choices.conditionA.trim() || "baseline";
  const condB = choices.conditionB.trim() || "gonogo";

  // Map strategy to base Compass answers first, then enrich with strategy-specific heads/sweeps
  let baseGoal: CompassGoal = "oscillations";
  let baseDesign: CompassDesign =
    choices.goal === "compare_tasks" || choices.goal === "predict_recognition"
      ? "paired_ab"
      : choices.controlConfounders
        ? "repeated_covariates"
        : "multi_condition";

  switch (choices.strategy) {
    case "event_erp":
      baseGoal = "erp";
      break;
    case "region_sync":
      baseGoal = "connectivity";
      break;
    case "foundation_heads":
      baseGoal = "foundation_decode";
      baseDesign = "paired_ab";
      break;
    case "landscape_drift":
    case "state_dwell":
    case "retest_fingerprint":
      baseGoal = "topology";
      break;
    case "mixed_covariates":
      baseGoal = "longitudinal_lmm";
      baseDesign = "repeated_covariates";
      break;
    default:
      baseGoal = "oscillations";
      break;
  }

  const base = buildCompassPipeline({
    goal: baseGoal,
    dataMode: choices.rawSignal ? "raw_signal" : "stored_fast",
    design: choices.controlConfounders ? "repeated_covariates" : baseDesign,
    conditionA: condA,
    conditionB: condB,
  }).experiment;

  const steps = [...base.steps];
  const lastFeatureStep =
    [...steps]
      .reverse()
      .find(
        (s) =>
          s.kind === "spectral_neuro" ||
          s.kind === "encode" ||
          s.kind === "quality_gate" ||
          s.kind === "connectivity"
      )?.id ?? steps[0]?.id;

  if (
    choices.strategy === "ml_recognition" ||
    choices.strategy === "linear_interpretable"
  ) {
    return {
      ...base,
      question: {
        kind: "ab",
        label: "block_kind",
        a: condA,
        b: condB,
        min_days: 5,
        max_days: 30,
      },
      steps: [
        ...steps.filter((s) => s.kind !== "classify"),
        {
          id: "clf",
          kind: "classify",
          input: lastFeatureStep,
          classifier: "logistic",
          sweep: { classifier: ["logistic", "lda"] },
          validation: ["new_person", "personalized"],
        },
      ],
    };
  }

  if (choices.strategy === "nonlinear_ensemble") {
    return {
      ...base,
      question: {
        kind: "ab",
        label: "block_kind",
        a: condA,
        b: condB,
        min_days: 5,
        max_days: 30,
      },
      steps: [
        ...steps.filter((s) => s.kind !== "classify"),
        {
          id: "clf",
          kind: "classify",
          input: lastFeatureStep,
          classifier: "svm_rbf",
          sweep: { classifier: ["svm_rbf", "random_forest", "logistic"] },
          validation: ["new_person", "personalized"],
        },
      ],
    };
  }

  if (choices.strategy === "state_dwell") {
    const mapStep = steps.find((s) => s.kind === "graph")?.id;
    if (mapStep && !steps.some((s) => s.kind === "dynamic_states")) {
      steps.push(createStep(steps, "dynamic_states", mapStep));
    }
    return { ...base, steps };
  }

  if (choices.strategy === "retest_fingerprint") {
    const mapStep = steps.find((s) => s.kind === "graph")?.id;
    if (mapStep && !steps.some((s) => s.kind === "reliability")) {
      steps.push(createStep(steps, "reliability", mapStep));
    }
    return { ...base, steps };
  }

  return base;
}
