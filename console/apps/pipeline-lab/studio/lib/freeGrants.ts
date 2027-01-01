/**
 * Catalog of free academic computing & storage programs for EEG scientists worldwide,
 * plus a deterministic pipeline-aware Technical Justification generator for fast-track
 * resource applications (DRAC RAS, NSF ACCESS Explore, EBRAINS Fenix, EuroHPC, NSG-R).
 */
import type { ComputeTargetCreateIn, LabGraphExperiment } from "./types";

export type GrantRegionFilter = "all" | "canada" | "us" | "europe";
export type GrantRoleFilter = "student_postdoc" | "faculty_pi";
export type GrantKindFilter = "all" | "compute" | "storage";

export type GrantProgramId =
  | "nsg_nemar"
  | "ebrains_global"
  | "drac_slurm"
  | "drac_arbutus_ras"
  | "nsf_access_explore"
  | "eurohpc_dev"
  | "openneuro_dandi"
  | "zenodo_cern"
  | "borealis_frdr";

export interface FreeGrantProgram {
  id: GrantProgramId;
  category: "compute" | "storage";
  /** `"worldwide"` programs (like NSG/NEMAR and EBRAINS) match every regional filter! */
  scope: "worldwide" | "canada" | "us" | "europe";
  studentCanApplyDirectly: boolean;
  piSponsorNote?: boolean;
  applyUrl: string;
  connectDriver?: ComputeTargetCreateIn["kind"];
}

export const FREE_GRANT_PROGRAMS: readonly FreeGrantProgram[] = [
  {
    id: "nsg_nemar",
    category: "compute",
    scope: "worldwide",
    studentCanApplyDirectly: true,
    applyUrl: "https://www.nsgportal.org/",
    connectDriver: "nsg_rest",
  },
  {
    id: "ebrains_global",
    category: "compute",
    scope: "worldwide",
    studentCanApplyDirectly: true,
    applyUrl: "https://www.ebrains.eu/register",
    connectDriver: "ebrains_unicore",
  },
  {
    id: "drac_slurm",
    category: "compute",
    scope: "canada",
    studentCanApplyDirectly: true,
    piSponsorNote: true,
    applyUrl: "https://ccdb.alliancecan.ca/",
    connectDriver: "drac_globus_slurm",
  },
  {
    id: "drac_arbutus_ras",
    category: "compute",
    scope: "canada",
    studentCanApplyDirectly: false,
    piSponsorNote: true,
    applyUrl: "https://docs.alliancecan.ca/wiki/Cloud_RAS",
    connectDriver: "arbutus_https",
  },
  {
    id: "nsf_access_explore",
    category: "compute",
    scope: "us",
    studentCanApplyDirectly: true,
    applyUrl: "https://allocations.access-ci.org/",
    connectDriver: "arbutus_https",
  },
  {
    id: "eurohpc_dev",
    category: "compute",
    scope: "europe",
    studentCanApplyDirectly: false,
    piSponsorNote: true,
    applyUrl: "https://access.eurohpc-ju.europa.eu/",
    connectDriver: "ebrains_unicore",
  },
  {
    id: "openneuro_dandi",
    category: "storage",
    scope: "worldwide",
    studentCanApplyDirectly: true,
    applyUrl: "https://openneuro.org/",
  },
  {
    id: "zenodo_cern",
    category: "storage",
    scope: "worldwide",
    studentCanApplyDirectly: true,
    applyUrl: "https://zenodo.org/",
  },
  {
    id: "borealis_frdr",
    category: "storage",
    scope: "canada",
    studentCanApplyDirectly: true,
    applyUrl: "https://www.frdr-dfdr.ca/",
  },
];

/** Filter free academic compute & storage programs by region, role, and resource kind. */
export function filterGrantPrograms(opts: {
  region: GrantRegionFilter;
  role: GrantRoleFilter;
  kind: GrantKindFilter;
  includePiSponsored?: boolean;
}): FreeGrantProgram[] {
  return FREE_GRANT_PROGRAMS.filter((p) => {
    if (opts.kind !== "all" && p.category !== opts.kind) return false;
    if (
      opts.region !== "all" &&
      p.scope !== "worldwide" &&
      p.scope !== opts.region
    ) {
      return false;
    }
    if (
      opts.role === "student_postdoc" &&
      !opts.includePiSponsored &&
      !p.studentCanApplyDirectly
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Generate a ready-to-paste technical justification paragraph tailored to the user's
 * current Lumentis Studio pipeline DAG (software stack, algorithmic complexity, and
 * concrete vCPU / GPU / RAM / disk sizing).
 */
export function buildGrantJustification(
  experiment: LabGraphExperiment,
  programId: GrantProgramId,
  locale: "en" | "it" = "en"
): string {
  const steps = experiment.steps ?? [];
  const stepKinds = new Set(steps.map((s) => s.kind));
  const encoders = steps
    .filter((s) => s.kind === "encode")
    .map((s) => String((s as Record<string, unknown>).model ?? "band_power"));
  const usesBfm = encoders.some((m) => m !== "band_power" && m !== "alpha");
  const usesNeuralOrMl = steps.some((s) => s.kind === "classify");
  const usesTopology =
    stepKinds.has("graph") ||
    stepKinds.has("dynamic_states") ||
    stepKinds.has("percolation");
  const usesRawWaveform =
    stepKinds.has("preprocess") ||
    stepKinds.has("connectivity") ||
    stepKinds.has("erp");
  const nRecs = experiment.filters?.max_recordings ?? 50;
  const title = experiment.title?.trim() || " Quantitative EEG Biomarker Study";

  const recVcpus = usesBfm || usesTopology ? 16 : 8;
  const recRamGb = usesBfm || usesRawWaveform ? 64 : 32;
  const recGpu = usesBfm
    ? "1x NVIDIA A100 / H100 (or V100 32 GB) GPU for pretrained Brain Foundation Model inference and fine-tuning"
    : usesNeuralOrMl
      ? "1x data-center GPU (or 16-core SIMD CPU node) for cross-validated neural/kernel decoding sweeps"
      : "multi-core CPU compute nodes (no dedicated GPU required)";
  const recStorageGb = usesRawWaveform || usesBfm ? 250 : 50;

  const methodsList: string[] = [];
  if (usesRawWaveform) {
    methodsList.push(
      locale === "it"
        ? "filtraggio EEG a fase zero, rimozione artefatti ASR e analisi spettrale/connettività"
        : "zero-phase EEG filtering, ASR artefact subspace reconstruction, and spectral/phase-synchrony estimation"
    );
  }
  if (usesBfm) {
    methodsList.push(
      locale === "it"
        ? `estrazione di rappresentazioni con Brain Foundation Models (${encoders.join(", ")}) in PyTorch`
        : `pretrained Brain Foundation Model feature extraction (${encoders.join(", ")}) in PyTorch`
    );
  }
  if (usesTopology) {
    methodsList.push(
      locale === "it"
        ? "coperture topologiche Ball Mapper / CkNN e modelli dinamici di stato markoviani"
        : "Continuous k-Nearest-Neighbours (CkNN) Ball Mapper topological state-space covers and Markov state dynamics"
    );
  }
  if (usesNeuralOrMl) {
    methodsList.push(
      locale === "it"
        ? "validazione incrociata StratifiedGroupKFold fuori soggetto con reti neurali MLP / classificatori non lineari e test di permutazione"
        : "out-of-subject StratifiedGroupKFold decoding (MLP neural networks / kernel SVMs / ensembles) with block-shuffled permutation null benchmarks"
    );
  }
  if (
    stepKinds.has("stats") ||
    stepKinds.has("mixed_model") ||
    methodsList.length === 0
  ) {
    methodsList.push(
      locale === "it"
        ? "modelli lineari a effetti misti REML e test d'ipotesi con 2.000 permutazioni e correzione FDR"
        : "profiled-REML Linear Mixed-Effects Models and 2,000-permutation FDR-corrected hypothesis tests"
    );
  }

  const isCloudVm =
    programId === "drac_arbutus_ras" || programId === "nsf_access_explore";

  if (locale === "it") {
    const cloudWhy = isCloudVm
      ? "È richiesta un'istanza VM cloud persistente (con API HTTPS containerizzata e object storage S3) anziché soli job batch per orchestrare esecuzioni riproducibili su pipeline EEG-BIDS interattive."
      : "L'infrastruttura HPC/cloud richiesta supera la memoria e il parallelismo di una workstation locale e garantisce piena riproducibilità tramite container Python (NumPy, SciPy, scikit-learn, PyTorch).";
    return [
      `Titolo progetto: ${title}.`,
      `Giustificazione tecnica: Questo progetto esegue una pipeline riproducibile di neurofisiologia quantitativa (${steps.length} stadi su ~${nRecs}+ registrazioni EEG-BIDS) comprendente ${methodsList.join("; ")}.`,
      cloudWhy,
      `Risorse stimate richieste: ${recVcpus} vCPU, ${recRamGb} GB RAM, ${usesBfm ? "1 GPU (A100/H100/V100)" : "nodi CPU multi-core"} e ${recStorageGb} GB di spazio per derivati EEG pseudonimizzati e checkpoint dei modelli.`,
    ].join(" ");
  }

  const cloudWhyEn = isCloudVm
    ? "A persistent cloud VM with S3-compatible object storage is requested rather than batch-only queues so our containerized Python execution service (FastAPI, NumPy, SciPy, scikit-learn, PyTorch) can serve reproducible, on-demand EEG-BIDS pipeline runs and store pseudonymized derivatives."
    : "High-performance compute nodes are required because multi-subject cross-validation, permutation null distributions, and foundation-model tensor operations exceed single-workstation RAM and CPU/GPU throughput.";

  return [
    `Project Title: ${title}.`,
    `Technical Justification: This project runs a ${steps.length}-stage reproducible EEG neurophysiology pipeline across ~${nRecs}+ multi-session recordings, performing ${methodsList.join("; ")}.`,
    cloudWhyEn,
    `Estimated Resource Profile: ${recVcpus} vCPUs, ${recRamGb} GB RAM, ${recGpu}, and ${recStorageGb} GB of scratch/object storage for pseudonymized BIDS derivatives and cross-validated model outputs.`,
  ].join(" ");
}
