"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  ErrorBanner,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
  cn,
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useErrorText } from "@console/components/useErrorText";
import { query } from "@console/lib/client";
import {
  OPEN_PUBLIC_DATASETS,
  detectCohortQuirks,
  type OpenPublicDataset,
} from "./lib/publicCatalog";
import { adaptExperimentForTabularDataset } from "./lib/dag";
import type {
  CovariateMergeIn,
  DatasetCreateIn,
  DatasetOut,
  EdfFileIn,
  OpenNeuroDatasetHit,
  Schemas,
} from "./lib/types";
import { parseTags } from "./lib/studio";
import { FreeResourcesGuide } from "./FreeResourcesGuide";
import { Modal, Panel } from "./shared";
import { useStudio } from "./StudioContext";

type Filters = NonNullable<Schemas["LabGraphExperimentIn"]["filters"]>;
type Recording = Schemas["EegRecordingOut"];
type RecordingDetail = Schemas["EegDetailOut"];
type DatasetKind = DatasetCreateIn extends { kind?: infer K }
  ? NonNullable<K>
  : never;
type Visibility = "private" | "shared" | "public";

const KINDS: DatasetKind[] = [
  "edf_upload",
  "csv_table",
  "postgres_readonly",
  "redcap_api",
  "https_csv",
  "s3_bucket",
];
const VISIBILITIES: Visibility[] = ["private", "shared", "public"];

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Connect an external table OR search & fetch an Open Public EEG benchmark (No DUA required). */
export function DatasetModal({
  initialMode = "public",
  onClose,
}: {
  initialMode?: "public" | "custom" | "free_guide";
  onClose: () => void;
}) {
  const t = useTranslations("console.pipelineLab.studio.cohort.dataset");
  const tp = useTranslations("console.pipelineLab.studio.cohort.publicCatalog");
  const errorText = useErrorText();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, env, experiment, setExperiment } = useStudio();
  const [mode, setMode] = useState<"public" | "custom" | "free_guide">(
    initialMode
  );
  const [searchText, setSearchText] = useState("");
  const [excludeQuirks, setExcludeQuirks] = useState(true);
  const [kind, setKind] = useState<DatasetKind>("csv_table");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [csvText, setCsvText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [postgresUri, setPostgresUri] = useState("");
  const [neonBranch, setNeonBranch] = useState("");
  const [tableName, setTableName] = useState("");
  const [edfFiles, setEdfFiles] = useState<EdfFileIn[]>([]);
  const [edfDefaultLabel, setEdfDefaultLabel] = useState("rest");
  const [redcapUrl, setRedcapUrl] = useState("");
  const [redcapToken, setRedcapToken] = useState("");
  const [s3Bucket, setS3Bucket] = useState("");
  const [s3Prefix, setS3Prefix] = useState("");
  const [s3EndpointUrl, setS3EndpointUrl] = useState("");
  const [s3Region, setS3Region] = useState("us-east-1");
  const [s3AccessKey, setS3AccessKey] = useState("");
  const [s3SecretKey, setS3SecretKey] = useState("");
  const [openneuroAcc, setOpenneuroAcc] = useState("ds004504");
  const [personCol, setPersonCol] = useState("person");
  const [labelCol, setLabelCol] = useState("label");
  const [sessionCol, setSessionCol] = useState("");
  const [featureCols, setFeatureCols] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [shareEmail, setShareEmail] = useState("");

  const openneuroSearch = useQuery({
    queryKey: ["studio-openneuro-search", env, searchText],
    queryFn: () =>
      client.get<OpenNeuroDatasetHit[]>(
        `lab/openneuro/search${query({ q: searchText.trim() || undefined })}`
      ),
    enabled: env !== null && mode === "public",
  });
  const openneuroHits = Array.isArray(openneuroSearch.data)
    ? openneuroSearch.data
    : [];

  const streamOpenNeuro = useMutation({
    mutationFn: (acc: string) =>
      client.post<DatasetOut>("lab/datasets", {
        name: acc.trim(),
        description: `OpenNeuro S3 BIDS stream (${acc.trim()})`,
        kind: "openneuro_s3",
        visibility: "private",
        openneuro_accession: acc.trim(),
        max_subjects: 12,
        s3_prefix: "",
      } satisfies DatasetCreateIn),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-datasets", env],
      });
      setExperiment(
        adaptExperimentForTabularDataset(experiment, {
          id: created.id,
          name: created.name,
          labels: created.labels,
        })
      );
      toast(
        "success",
        t("connected", { name: created.name, rows: created.n_rows })
      );
      onClose();
    },
  });

  const fetchPublic = useMutation({
    mutationFn: async (ds: OpenPublicDataset) => {
      const csv = ds.generateCsv(excludeQuirks);
      return client.post<DatasetOut>("lab/datasets", {
        name: `${ds.source} ${ds.code} — ${tp(`items.${ds.id}.title`)}`,
        description: tp(`items.${ds.id}.desc`),
        kind: "csv_table",
        visibility: "private",
        csv_text: csv,
        max_subjects: 16,
        s3_prefix: "",
        schema_map: {
          person_col: "person",
          label_col: "label",
          session_col: "session",
          feature_cols: [...ds.featureCols],
        },
      } satisfies DatasetCreateIn);
    },
    onSuccess: (created, ds) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-datasets", env],
      });
      setExperiment(
        adaptExperimentForTabularDataset(experiment, {
          id: created.id,
          name: created.name,
          labels:
            created.labels.length > 0 ? created.labels : [...ds.conditions],
        })
      );
      toast(
        "success",
        t("connected", { name: created.name, rows: created.n_rows })
      );
      onClose();
    },
  });

  const filteredPublic = OPEN_PUBLIC_DATASETS.filter((ds) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return (
      ds.code.toLowerCase().includes(q) ||
      ds.source.toLowerCase().includes(q) ||
      ds.tags.some((tag) => tag.includes(q)) ||
      tp(`items.${ds.id}.title`).toLowerCase().includes(q) ||
      tp(`items.${ds.id}.desc`).toLowerCase().includes(q)
    );
  });

  const create = useMutation({
    mutationFn: async () => {
      const created = await client.post<DatasetOut>("lab/datasets", {
        name,
        description,
        kind,
        visibility,
        csv_text: kind === "csv_table" ? csvText : null,
        source_url: kind === "https_csv" ? sourceUrl : null,
        postgres_uri: kind === "postgres_readonly" ? postgresUri : null,
        edf_files: kind === "edf_upload" ? edfFiles : [],
        redcap_url: kind === "redcap_api" ? redcapUrl : null,
        redcap_token: kind === "redcap_api" ? redcapToken : null,
        s3_bucket: kind === "s3_bucket" ? s3Bucket : null,
        s3_prefix: kind === "s3_bucket" ? s3Prefix : "",
        s3_endpoint_url:
          kind === "s3_bucket" ? s3EndpointUrl.trim() || null : null,
        s3_region: kind === "s3_bucket" ? s3Region.trim() || null : null,
        s3_access_key: kind === "s3_bucket" ? s3AccessKey.trim() || null : null,
        s3_secret_key: kind === "s3_bucket" ? s3SecretKey.trim() || null : null,
        max_subjects: 16,
        schema_map: {
          person_col: personCol || "person",
          label_col: labelCol || "label",
          session_col: sessionCol || null,
          feature_cols: parseTags(featureCols),
          table_name: kind === "postgres_readonly" ? tableName || null : null,
          neon_branch:
            kind === "postgres_readonly" ? neonBranch.trim() || null : null,
        },
      } satisfies DatasetCreateIn);
      if (shareEmail.trim()) {
        await client.post(`lab/datasets/${created.id}/share`, {
          email: shareEmail.trim(),
          permission: "view",
        });
      }
      return created;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-datasets", env],
      });
      setExperiment({ ...experiment, dataset_id: created.id });
      toast(
        "success",
        t("connected", { name: created.name, rows: created.n_rows })
      );
      onClose();
    },
  });

  return (
    <Modal title={t("title")} onClose={onClose}>
      <div className="mb-4 inline-flex rounded-full border border-hairline bg-surface-2 p-1 text-[12px]">
        <button
          type="button"
          onClick={() => setMode("public")}
          className={cn(
            "rounded-full px-3.5 py-1 font-medium transition-colors",
            mode === "public"
              ? "bg-surface text-ink shadow-xs"
              : "text-ink-2 hover:text-ink"
          )}
        >
          {tp("tabPublic")}
        </button>
        <button
          type="button"
          onClick={() => setMode("custom")}
          className={cn(
            "rounded-full px-3.5 py-1 font-medium transition-colors",
            mode === "custom"
              ? "bg-surface text-ink shadow-xs"
              : "text-ink-2 hover:text-ink"
          )}
        >
          {tp("tabCustom")}
        </button>
        <button
          type="button"
          onClick={() => setMode("free_guide")}
          className={cn(
            "rounded-full px-3.5 py-1 font-medium transition-colors",
            mode === "free_guide"
              ? "bg-surface text-ink shadow-xs"
              : "text-ink-2 hover:text-ink"
          )}
        >
          {tp("tabFreeGuide")}
        </button>
      </div>

      {mode === "free_guide" ? (
        <FreeResourcesGuide defaultKind="storage" />
      ) : mode === "public" ? (
        <div className="space-y-3.5">
          <p className="text-[12.5px] leading-relaxed text-ink-2">
            {tp("intro")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={tp("searchPlaceholder")}
              className="flex-1"
            />
            <label className="flex items-center gap-1.5 text-[12px] text-ink">
              <input
                type="checkbox"
                checked={excludeQuirks}
                onChange={(e) => setExcludeQuirks(e.target.checked)}
              />
              <span>{tp("autoExcludeQuirks")}</span>
            </label>
          </div>
          {fetchPublic.error && (
            <ErrorBanner message={errorText(fetchPublic.error)} />
          )}
          <ul className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {filteredPublic.map((ds) => (
              <li
                key={ds.id}
                className="rounded-xl border border-hairline bg-surface-2/60 p-3.5 transition-colors hover:border-hairline-strong"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {`${ds.source} · ${ds.licence}`}
                      </span>
                      <span className="font-mono text-[11px] text-ink-3">
                        {ds.code}
                      </span>
                      <span className="text-[11px] text-ink-2">
                        {tp("meta", {
                          n: ds.nPeople,
                          channels: ds.channels,
                        })}
                      </span>
                    </div>
                    <h3 className="mt-1 text-[13.5px] font-semibold text-ink">
                      {tp(`items.${ds.id}.title`)}
                    </h3>
                    <p className="mt-0.5 text-[12px] leading-snug text-ink-2">
                      {tp(`items.${ds.id}.desc`)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={fetchPublic.isPending}
                    onClick={() => fetchPublic.mutate(ds)}
                  >
                    {fetchPublic.isPending ? <Spinner /> : null}
                    {tp("fetchButton")}
                  </Button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/8 px-2.5 py-1.5 text-[11.5px] text-amber-200">
                  <span className="font-semibold">{tp("quirkBadge")}</span>
                  <span>{tp(`items.${ds.id}.quirk`)}</span>
                  <span className="font-mono text-[10.5px] text-amber-300/90">
                    {`[${ds.quirkSubjects.join(", ")}]`}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {/* Direct Zero-Key OpenNeuro Public Cloud Streamer */}
          <div className="rounded-xl border border-[var(--trail-b)]/30 bg-[var(--trail-b)]/8 p-3.5">
            <div className="text-[12.5px] font-semibold text-ink">
              {tp("openneuroTitle")}
            </div>
            <p className="mt-0.5 text-[11.5px] text-ink-2">
              {tp("openneuroSub")}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Input
                value={openneuroAcc}
                onChange={(e) => setOpenneuroAcc(e.target.value)}
                placeholder="ds004504"
                className="w-36 font-mono text-[12px]"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={streamOpenNeuro.isPending || !openneuroAcc.trim()}
                onClick={() => streamOpenNeuro.mutate(openneuroAcc)}
              >
                {streamOpenNeuro.isPending && <Spinner />}
                {tp("openneuroStreamButton")}
              </Button>
              {openneuroHits.slice(0, 3).map((hit) => (
                <button
                  key={hit.accession}
                  type="button"
                  onClick={() => setOpenneuroAcc(hit.accession)}
                  className="rounded-full border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 hover:border-[var(--trail-b)] hover:text-ink"
                >
                  {hit.accession}
                </button>
              ))}
            </div>
            {streamOpenNeuro.error && (
              <div className="mt-2">
                <ErrorBanner message={errorText(streamOpenNeuro.error)} />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label={t("kind")}>
            <Select
              value={kind}
              onChange={(e) => setKind(e.target.value as DatasetKind)}
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`kinds.${k}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("name")}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
          <Field label={t("description")}>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          {kind === "edf_upload" && (
            <>
              <Field label={t("edfLabel")}>
                <Input
                  value={edfDefaultLabel}
                  onChange={(e) => setEdfDefaultLabel(e.target.value)}
                  placeholder="rest"
                />
              </Field>
              <Field label={t("edfFiles")} hint={t("edfHint")}>
                <Input
                  type="file"
                  accept=".edf"
                  multiple
                  onChange={async (e) => {
                    const picked = Array.from(e.target.files ?? []);
                    const encoded: EdfFileIn[] = [];
                    for (const f of picked.slice(0, 24)) {
                      const buf = await f.arrayBuffer();
                      const stem = f.name.replace(/\.edf$/i, "");
                      const taskMatch = /task-([A-Za-z0-9]+)/i.exec(stem);
                      const subMatch = /(sub-[A-Za-z0-9]+)/i.exec(stem);
                      encoded.push({
                        filename: f.name,
                        person: subMatch?.[1] ?? "",
                        label: taskMatch?.[1] ?? (edfDefaultLabel || "rest"),
                        session: 1,
                        content_b64: arrayBufferToBase64(buf),
                      });
                    }
                    setEdfFiles(encoded);
                    if (!name.trim() && picked[0]) {
                      setName(picked[0].name.replace(/\.edf$/i, ""));
                    }
                  }}
                />
              </Field>
              {edfFiles.length > 0 && (
                <p className="text-[11.5px] text-emerald-300">
                  {t("edfReady", { n: edfFiles.length })}
                </p>
              )}
            </>
          )}
          {kind === "csv_table" && (
            <>
              <Field label={t("file")}>
                <Input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setCsvText(await file.text());
                  }}
                />
              </Field>
              <Field label={t("paste")} hint={t("pasteHint")}>
                <Textarea
                  className="font-mono text-[12px]"
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              </Field>
            </>
          )}
          {kind === "https_csv" && (
            <Field label={t("url")}>
              <Input
                type="url"
                placeholder="https://"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
              />
            </Field>
          )}
          {kind === "postgres_readonly" && (
            <>
              <Field label={t("postgresUri")} hint={t("postgresHint")}>
                <Input
                  type="password"
                  autoComplete="off"
                  value={postgresUri}
                  onChange={(e) => setPostgresUri(e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("table")}>
                  <Input
                    value={tableName}
                    onChange={(e) => setTableName(e.target.value)}
                  />
                </Field>
                <Field label={t("neonBranch")}>
                  <Input
                    value={neonBranch}
                    onChange={(e) => setNeonBranch(e.target.value)}
                    placeholder="main"
                  />
                </Field>
              </div>
            </>
          )}
          {kind === "redcap_api" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t("redcapUrl")}>
                <Input
                  type="url"
                  placeholder="https://redcap.institution.ca/api/"
                  value={redcapUrl}
                  onChange={(e) => setRedcapUrl(e.target.value)}
                />
              </Field>
              <Field label={t("redcapToken")}>
                <Input
                  type="password"
                  autoComplete="off"
                  value={redcapToken}
                  onChange={(e) => setRedcapToken(e.target.value)}
                />
              </Field>
            </div>
          )}
          {kind === "s3_bucket" && (
            <div className="space-y-3 rounded-xl border border-hairline bg-surface-2/50 p-3">
              <p className="text-[11.5px] text-ink-2">{t("s3Hint")}</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("s3Bucket")}>
                  <Input
                    value={s3Bucket}
                    onChange={(e) => setS3Bucket(e.target.value)}
                    placeholder="openneuro.org"
                  />
                </Field>
                <Field label={t("s3Prefix")}>
                  <Input
                    value={s3Prefix}
                    onChange={(e) => setS3Prefix(e.target.value)}
                    placeholder="ds004504/"
                  />
                </Field>
                <Field label={t("s3Endpoint")}>
                  <Input
                    type="url"
                    value={s3EndpointUrl}
                    onChange={(e) => setS3EndpointUrl(e.target.value)}
                    placeholder="https://s3.arbutus.cloud.computecanada.ca"
                  />
                </Field>
                <Field label={t("s3Region")}>
                  <Input
                    value={s3Region}
                    onChange={(e) => setS3Region(e.target.value)}
                  />
                </Field>
                <Field label={t("s3AccessKey")}>
                  <Input
                    value={s3AccessKey}
                    onChange={(e) => setS3AccessKey(e.target.value)}
                  />
                </Field>
                <Field label={t("s3SecretKey")}>
                  <Input
                    type="password"
                    autoComplete="off"
                    value={s3SecretKey}
                    onChange={(e) => setS3SecretKey(e.target.value)}
                  />
                </Field>
              </div>
            </div>
          )}
          <div className="text-[13px] font-semibold">{t("mapping")}</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("personCol")}>
              <Input
                value={personCol}
                onChange={(e) => setPersonCol(e.target.value)}
              />
            </Field>
            <Field label={t("labelCol")}>
              <Input
                value={labelCol}
                onChange={(e) => setLabelCol(e.target.value)}
              />
            </Field>
            <Field label={t("sessionCol")}>
              <Input
                value={sessionCol}
                onChange={(e) => setSessionCol(e.target.value)}
              />
            </Field>
            <Field label={t("featureCols")} hint={t("featureColsHint")}>
              <Input
                value={featureCols}
                onChange={(e) => setFeatureCols(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("visibility")}>
              <Select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
              >
                {VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {t(`visibilities.${v}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("shareWith")}>
              <Input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
              />
            </Field>
          </div>
          {create.error && <ErrorBanner message={errorText(create.error)} />}
          <Button
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending && <Spinner />}
            {t("connect")}
          </Button>
        </div>
      )}
    </Modal>
  );
}

/**
 * Tab 2: who the run reads. Cohort filters write into the experiment's `filters`; the EEG
 * archive preview shows the research-consented recordings of this environment; external
 * tables are connected from a modal and become the experiment's `dataset_id`.
 */
export function CohortTab() {
  const t = useTranslations("console.pipelineLab.studio.cohort");
  const ts = useTranslations("console.pipelineLab.studio");
  const errorText = useErrorText();
  const { client, env, options, experiment, setExperiment, setTab } =
    useStudio();
  const [modalMode, setModalMode] = useState<
    "public" | "custom" | "free_guide" | null
  >(null);
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const [covOpen, setCovOpen] = useState(false);
  const [covSource, setCovSource] = useState<"csv" | "redcap">("redcap");
  const [covPersonCol, setCovPersonCol] = useState("participant_id");
  const [covCsvText, setCovCsvText] = useState("");
  const [covRedcapUrl, setCovRedcapUrl] = useState("");
  const [covRedcapToken, setCovRedcapToken] = useState("");
  const toast = useToast();
  const queryClient = useQueryClient();
  const filters: Filters = experiment.filters ?? {
    max_recordings: 50,
    research_consent_only: true,
  };
  const hasAdvancedFilter = Boolean(
    filters.device ||
    filters.age_band ||
    filters.sex ||
    filters.min_quality ||
    (filters.max_recordings && filters.max_recordings !== 50)
  );
  const [moreOpen, setMoreOpen] = useState(hasAdvancedFilter);
  const setFilter = (patch: Partial<Filters>) =>
    setExperiment({ ...experiment, filters: { ...filters, ...patch } });

  const datasets = useQuery({
    queryKey: ["studio-datasets", env],
    queryFn: () => client.get<DatasetOut[]>("lab/datasets"),
    enabled: env !== null,
  });
  const datasetsList = Array.isArray(datasets.data) ? datasets.data : [];
  const activeDataset =
    datasetsList.find((d) => d.id === experiment.dataset_id) ?? null;

  const mergeCovs = useMutation({
    mutationFn: () => {
      if (!activeDataset) throw new Error("No active dataset");
      return client.post<DatasetOut>(
        `lab/datasets/${activeDataset.id}/covariates`,
        {
          source: covSource,
          person_col: covPersonCol.trim() || "participant_id",
          csv_text: covSource === "csv" ? covCsvText : null,
          redcap_url: covSource === "redcap" ? covRedcapUrl : null,
          redcap_token: covSource === "redcap" ? covRedcapToken : null,
        } satisfies CovariateMergeIn
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-datasets", env],
      });
      toast("success", t("loadedShelf.covMergedToast"));
      setCovOpen(false);
    },
  });

  const archive = useQuery({
    queryKey: ["archive-recordings", env, filters.device, filters.min_quality],
    queryFn: () =>
      client.get<Recording[]>(
        `archive/recordings${query({
          limit: 25,
          device: filters.device ?? undefined,
          quality: filters.min_quality ?? undefined,
        })}`
      ),
    enabled: env !== null,
  });

  const detail = useQuery({
    queryKey: ["archive-recording-detail", env, inspectedKey],
    queryFn: () =>
      client.get<RecordingDetail>(`archive/recordings/${inspectedKey}`),
    enabled: env !== null && inspectedKey !== null,
  });

  const quirks = detectCohortQuirks(
    options,
    archive.data,
    experiment.question?.kind === "ab"
      ? { a: experiment.question.a, b: experiment.question.b }
      : undefined
  );

  const choice = (
    key: keyof Filters,
    items: { value: string; label: string | null }[] | undefined
  ) => (
    <Field label={t(`filters.${key}` as "filters.device")}>
      <Select
        value={(filters[key] as string | null | undefined) ?? ""}
        onChange={(e) =>
          setFilter({ [key]: e.target.value || null } as Partial<Filters>)
        }
      >
        <option value="">{t("any")}</option>
        {(items ?? []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label ?? o.value}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <Panel title={t("filtersTitle")}>
        {options && !options.available && options.reason && (
          <div className="mb-3">
            <ErrorBanner message={options.reason} />
          </div>
        )}
        {options && (
          <p className="mb-4 text-[13px] text-ink-2">
            {t("counts", {
              recordings: options.research_recordings,
              people: options.people,
            })}
            {options.recordings > options.research_recordings && (
              <span className="ml-1 text-ink-3">
                {t("totalHint", { total: options.recordings })}
              </span>
            )}
          </p>
        )}
        {options &&
          options.research_recordings === 0 &&
          options.recordings > 0 &&
          (filters.research_consent_only ?? true) && (
            <div className="mb-4 space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[12.5px] text-amber-200">
              <p>
                {t("internalHint", {
                  total: options.recordings,
                  env: env ?? "—",
                })}
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setFilter({ research_consent_only: false })}
              >
                {t("includeInternal")}
              </Button>
            </div>
          )}
        <div className="space-y-3">
          {experiment.question?.kind === "ab" && (
            <div className="rounded-xl border border-[var(--trail-b)]/30 bg-[var(--trail-b)]/10 px-3 py-2 text-[12px] text-ink">
              {t("studyFocus", {
                a: experiment.question.a || "A",
                b: experiment.question.b || "B",
              })}
            </div>
          )}
          {(datasetsList.length > 0 || Boolean(experiment.dataset_id)) && (
            <Field label={ts("dataset")}>
              <Select
                value={experiment.dataset_id ?? ""}
                onChange={(e) => {
                  const nextId = e.target.value || null;
                  if (!nextId) {
                    setExperiment({ ...experiment, dataset_id: null });
                    return;
                  }
                  const picked = datasetsList.find((d) => d.id === nextId);
                  if (picked) {
                    setExperiment(
                      adaptExperimentForTabularDataset(experiment, picked)
                    );
                  } else {
                    setExperiment({ ...experiment, dataset_id: nextId });
                  }
                }}
              >
                <option value="">{ts("datasetArchive")}</option>
                {datasetsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {choice("protocol_id", options?.protocols)}
          {choice("block_kind", options?.block_kinds)}
          <label className="flex items-center gap-2 pt-1 text-[13px]">
            <input
              type="checkbox"
              checked={filters.research_consent_only ?? true}
              onChange={(e) =>
                setFilter({ research_consent_only: e.target.checked })
              }
            />
            {t("filters.research_consent_only")}
          </label>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="text-[12px] font-medium text-[var(--trail-b)] hover:underline"
          >
            {moreOpen ? t("fewerFilters") : t("moreFilters")}
          </button>
          {moreOpen && (
            <div className="space-y-3 border-t border-hairline pt-3">
              {choice("device", options?.devices)}
              {choice("age_band", options?.age_bands)}
              {choice("sex", options?.sexes)}
              {choice("min_quality", options?.qualities)}
              <Field label={t("filters.max_recordings")}>
                <Input
                  type="number"
                  min={1}
                  max={options?.caps.max_recordings ?? 200}
                  value={filters.max_recordings}
                  onChange={(e) =>
                    setFilter({ max_recordings: Number(e.target.value) || 1 })
                  }
                />
              </Field>
            </div>
          )}
        </div>
      </Panel>
      <div className="space-y-5">
        {/* Loaded & Fetched Datasets Library Shelf ("Load" page right on Data tab!) */}
        <Panel
          title={t("loadedShelf.title")}
          subtitle={t("loadedShelf.subtitle")}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setModalMode("public")}>
                {t("publicCatalog.openButton")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setModalMode("custom")}
              >
                {t("connectDatabase")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setModalMode("free_guide")}
              >
                {t("publicCatalog.tabFreeGuide")}
              </Button>
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            {/* Built-in Brain Trails EEG Archive Source Card */}
            <div
              className={cn(
                "flex flex-col justify-between rounded-xl border p-3.5 transition-all",
                !experiment.dataset_id
                  ? "border-emerald-400/60 bg-emerald-500/10 shadow-xs"
                  : "border-hairline bg-surface hover:border-hairline-strong"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold tracking-wider text-emerald-400 uppercase">
                    {t("loadedShelf.archiveBadge")}
                  </span>
                  {!experiment.dataset_id && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                      {t("loadedShelf.activeBadge")}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[13.5px] font-semibold text-ink">
                  {ts("datasetArchive")}
                </div>
                <p className="mt-0.5 text-[12px] text-ink-2">
                  {t("loadedShelf.archiveMeta", {
                    n: options?.research_recordings ?? 0,
                    total: options?.recordings ?? 0,
                  })}
                </p>
              </div>
              {experiment.dataset_id && (
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setExperiment({ ...experiment, dataset_id: null })
                    }
                  >
                    {t("loadedShelf.loadButton")}
                  </Button>
                </div>
              )}
            </div>

            {/* Fetched Public & Uploaded External Datasets */}
            {datasetsList.map((ds) => {
              const isLoaded = experiment.dataset_id === ds.id;
              return (
                <div
                  key={ds.id}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border p-3.5 transition-all",
                    isLoaded
                      ? "border-emerald-400/60 bg-emerald-500/10 shadow-xs"
                      : "border-hairline bg-surface hover:border-hairline-strong"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold tracking-wider text-[var(--trail-b)] uppercase">
                        {ds.kind}
                      </span>
                      {isLoaded && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                          {t("loadedShelf.activeBadge")}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-[13.5px] font-semibold text-ink">
                      {ds.name}
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-2">
                      {t("loadedShelf.datasetMeta", {
                        people: ds.n_people,
                        rows: ds.n_rows,
                        features: ds.feature_names.length,
                      })}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!isLoaded ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          setExperiment(
                            adaptExperimentForTabularDataset(experiment, ds)
                          )
                        }
                      >
                        {t("loadedShelf.loadButton")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setTab("canvas")}
                      >
                        {t("loadedShelf.openPipeline")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        {/* Active Fetched / Connected Dataset Explorer Canvas (shown whenever dataset_id is loaded!) */}
        {activeDataset && (
          <Panel
            title={activeDataset.name}
            subtitle={activeDataset.description || t("loadedShelf.activeSub")}
            action={
              <Button size="sm" onClick={() => setTab("canvas")}>
                {t("loadedShelf.openPipeline")}
              </Button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
                  {t("loadedShelf.kpiCohort")}
                </div>
                <div className="mt-1 text-lg font-bold text-ink">
                  {t("loadedShelf.datasetMeta", {
                    people: activeDataset.n_people,
                    rows: activeDataset.n_rows,
                    features: activeDataset.feature_names.length,
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="text-[11px] font-semibold tracking-wider text-[var(--trail-b)] uppercase">
                  {t("loadedShelf.kpiConditions")}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeDataset.labels.map((lbl) => (
                    <span
                      key={lbl}
                      className="rounded-full border border-[var(--trail-b)]/40 bg-[var(--trail-b)]/12 px-2.5 py-0.5 text-[12px] font-medium text-ink"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="text-[11px] font-semibold tracking-wider text-[var(--trail-c)] uppercase">
                  {t("loadedShelf.kpiCapabilities")}
                </div>
                <p className="mt-1 text-[12px] leading-snug text-ink-2">
                  {t("loadedShelf.tabularNote")}
                </p>
              </div>
            </div>
            <div className="mt-3.5 rounded-xl border border-hairline bg-surface p-3">
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-ink-2 uppercase">
                {t("loadedShelf.featuresHeading")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeDataset.feature_names.map((fn) => (
                  <span
                    key={fn}
                    className="rounded-lg border border-hairline bg-surface-2 px-2.5 py-1 font-mono text-[11.5px] text-ink"
                  >
                    {fn}
                  </span>
                ))}
              </div>
            </div>

            {/* 1-Click Clinical & Questionnaire Covariate Merger (REDCap API or CSV) */}
            <div className="mt-3.5 rounded-xl border border-hairline bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-semibold text-ink">
                    {t("loadedShelf.covTitle")}
                  </div>
                  <p className="text-[11.5px] text-ink-2">
                    {t("loadedShelf.covSub")}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCovOpen((v) => !v)}
                >
                  {covOpen
                    ? t("loadedShelf.covClose")
                    : t("loadedShelf.covOpen")}
                </Button>
              </div>
              {covOpen && (
                <div className="mt-3 space-y-3 border-t border-hairline pt-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("loadedShelf.covSourceLabel")}>
                      <Select
                        value={covSource}
                        onChange={(e) =>
                          setCovSource(e.target.value as "csv" | "redcap")
                        }
                      >
                        <option value="redcap">
                          {t("loadedShelf.covRedcap")}
                        </option>
                        <option value="csv">{t("loadedShelf.covCsv")}</option>
                      </Select>
                    </Field>
                    <Field label={t("dataset.personCol")}>
                      <Input
                        value={covPersonCol}
                        onChange={(e) => setCovPersonCol(e.target.value)}
                      />
                    </Field>
                  </div>
                  {covSource === "redcap" ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={t("dataset.redcapUrl")}>
                        <Input
                          type="url"
                          placeholder="https://redcap.institution.ca/api/"
                          value={covRedcapUrl}
                          onChange={(e) => setCovRedcapUrl(e.target.value)}
                        />
                      </Field>
                      <Field label={t("dataset.redcapToken")}>
                        <Input
                          type="password"
                          autoComplete="off"
                          value={covRedcapToken}
                          onChange={(e) => setCovRedcapToken(e.target.value)}
                        />
                      </Field>
                    </div>
                  ) : (
                    <Field label={t("dataset.paste")}>
                      <Textarea
                        rows={4}
                        className="font-mono text-[12px]"
                        value={covCsvText}
                        onChange={(e) => setCovCsvText(e.target.value)}
                      />
                    </Field>
                  )}
                  {mergeCovs.error && (
                    <ErrorBanner message={errorText(mergeCovs.error)} />
                  )}
                  <Button
                    size="sm"
                    disabled={mergeCovs.isPending}
                    onClick={() => mergeCovs.mutate()}
                  >
                    {mergeCovs.isPending && <Spinner />}
                    {t("loadedShelf.covSubmit")}
                  </Button>
                </div>
              )}
            </div>
          </Panel>
        )}

        {/* Touch-to-Filter Visual Distributions & Deterministic Dataset Quirk Radar (Archive mode) */}
        {!activeDataset && options && (
          <Panel title={t("explorer.title")} subtitle={t("explorer.subtitle")}>
            <div className="grid gap-4 md:grid-cols-3">
              {/* Block / Task Distribution (Click to toggle block_kind filter) */}
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
                  {t("explorer.blocksBar")}
                </div>
                <div className="space-y-1.5">
                  {(options.block_kinds ?? []).slice(0, 5).map((bk) => {
                    const max = Math.max(
                      1,
                      ...(options.block_kinds ?? []).map((x) => x.recordings)
                    );
                    const pct = Math.round((bk.recordings / max) * 100);
                    const active = filters.block_kind === bk.value;
                    return (
                      <button
                        key={bk.value}
                        type="button"
                        onClick={() =>
                          setFilter({
                            block_kind: active ? null : bk.value,
                          })
                        }
                        className={cn(
                          "block w-full rounded-lg px-2 py-1 text-left text-[12px] transition-colors",
                          active
                            ? "bg-emerald-500/18 text-ink ring-1 ring-emerald-400/50"
                            : "hover:bg-surface-2"
                        )}
                      >
                        <div className="flex justify-between">
                          <span className="truncate font-medium">
                            {bk.label ?? bk.value}
                          </span>
                          <span className="font-mono text-[11px] text-ink-3">
                            {bk.recordings}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Signal Quality Distribution */}
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--trail-b)] uppercase">
                  {t("explorer.qualityBar")}
                </div>
                <div className="space-y-1.5">
                  {(options.qualities ?? []).map((q) => {
                    const max = Math.max(
                      1,
                      ...(options.qualities ?? []).map((x) => x.recordings)
                    );
                    const pct = Math.round((q.recordings / max) * 100);
                    const active = filters.min_quality === q.value;
                    return (
                      <button
                        key={q.value}
                        type="button"
                        onClick={() =>
                          setFilter({
                            min_quality: active
                              ? null
                              : (q.value as Filters["min_quality"]),
                          })
                        }
                        className={cn(
                          "block w-full rounded-lg px-2 py-1 text-left text-[12px] transition-colors",
                          active
                            ? "bg-[var(--trail-b)]/18 text-ink ring-1 ring-[var(--trail-b)]/50"
                            : "hover:bg-surface-2"
                        )}
                      >
                        <div className="flex justify-between">
                          <span className="truncate font-medium">
                            {q.label ?? q.value}
                          </span>
                          <span className="font-mono text-[11px] text-ink-3">
                            {q.recordings}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className="h-full rounded-full bg-[var(--trail-b)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hardware / Device Distribution */}
              <div className="rounded-xl border border-hairline bg-surface p-3">
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-[var(--trail-c)] uppercase">
                  {t("explorer.deviceBar")}
                </div>
                <div className="space-y-1.5">
                  {(options.devices ?? []).map((dv) => {
                    const max = Math.max(
                      1,
                      ...(options.devices ?? []).map((x) => x.recordings)
                    );
                    const pct = Math.round((dv.recordings / max) * 100);
                    const active = filters.device === dv.value;
                    return (
                      <button
                        key={dv.value}
                        type="button"
                        onClick={() =>
                          setFilter({
                            device: active ? null : dv.value,
                          })
                        }
                        className={cn(
                          "block w-full rounded-lg px-2 py-1 text-left text-[12px] transition-colors",
                          active
                            ? "bg-[var(--trail-c)]/18 text-ink ring-1 ring-[var(--trail-c)]/50"
                            : "hover:bg-surface-2"
                        )}
                      >
                        <div className="flex justify-between">
                          <span className="truncate font-medium">
                            {dv.label ?? dv.value}
                          </span>
                          <span className="font-mono text-[11px] text-ink-3">
                            {dv.recordings}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className="h-full rounded-full bg-[var(--trail-c)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Deterministic Dataset Quirk Flags (zero LLM key required!) */}
            {quirks.length > 0 && (
              <div className="mt-4 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="text-[11.5px] font-semibold tracking-wide text-amber-300 uppercase">
                  {t("explorer.quirksTitle")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {quirks.map((qk) => (
                    <span
                      key={qk.kind}
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-surface/80 px-3 py-1 text-[12px] text-ink"
                    >
                      <span className="text-amber-300">⚠</span>
                      <span>
                        {t(`explorer.quirks.${qk.kind}`, {
                          n: qk.count,
                          detail: qk.detail,
                        })}
                      </span>
                      {qk.kind === "mixed_devices" &&
                        options.devices?.[0]?.value && (
                          <button
                            type="button"
                            onClick={() =>
                              setFilter({ device: options.devices[0].value })
                            }
                            className="ml-1 font-semibold text-[var(--trail-b)] hover:underline"
                          >
                            {t("explorer.isolateDevice")}
                          </button>
                        )}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        )}

        {!activeDataset && (
          <Panel title={t("archiveTitle")}>
            {experiment.dataset_id && (
              <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink">
                {t("usingDataset")}
              </p>
            )}
            {archive.isPending && env !== null && <Spinner />}
            {archive.error && (
              <ErrorBanner message={errorText(archive.error)} />
            )}
            {archive.data && archive.data.length === 0 && (
              <p className="text-[13px] text-ink-2">{t("archiveEmpty")}</p>
            )}
            {archive.data && archive.data.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="text-[12px] text-ink-2">
                    <tr>
                      <th className="py-2 pr-3">{t("cols.person")}</th>
                      <th className="py-2 pr-3">{t("cols.month")}</th>
                      <th className="py-2 pr-3">{t("cols.protocol")}</th>
                      <th className="py-2 pr-3">{t("cols.blocks")}</th>
                      <th className="py-2 pr-3">{t("cols.device")}</th>
                      <th className="py-2 pr-3">{t("cols.quality")}</th>
                      <th className="py-2 pr-3">{t("cols.duration")}</th>
                      <th className="py-2 pr-3">{t("explorer.flagsCol")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {archive.data.map((r) => {
                      const isOpen = inspectedKey === r.key;
                      const shortSession =
                        r.duration_s !== null && r.duration_s < 180;
                      const noReve = r.derivatives && !r.derivatives.reve;
                      return (
                        <tr
                          key={r.key}
                          onClick={() =>
                            setInspectedKey((k) => (k === r.key ? null : r.key))
                          }
                          className={cn(
                            "cursor-pointer border-t border-hairline transition-colors hover:bg-surface-2/70",
                            isOpen && "bg-surface-2"
                          )}
                        >
                          <td className="py-2 pr-3 font-mono text-[12px]">
                            {r.person_key.slice(0, 8)}
                          </td>
                          <td className="py-2 pr-3">{r.month}</td>
                          <td className="py-2 pr-3">{r.protocol ?? "—"}</td>
                          <td className="py-2 pr-3">
                            <span className="inline-flex flex-wrap gap-1">
                              {r.blocks.length > 0
                                ? r.blocks.slice(0, 3).map((b) => (
                                    <span
                                      key={b}
                                      className="rounded bg-surface-3 px-1.5 py-0.5 text-[11px]"
                                    >
                                      {b}
                                    </span>
                                  ))
                                : "0"}
                            </span>
                          </td>
                          <td className="py-2 pr-3">{r.device ?? "—"}</td>
                          <td className="py-2 pr-3">{r.quality ?? "—"}</td>
                          <td className="py-2 pr-3">
                            {r.duration_s != null
                              ? t("minutes", {
                                  m: Math.round(r.duration_s / 60),
                                })
                              : "—"}
                          </td>
                          <td className="py-2 pr-3">
                            <span className="inline-flex flex-wrap gap-1 text-[10.5px]">
                              {shortSession && (
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-300">
                                  {t("explorer.shortBadge")}
                                </span>
                              )}
                              {noReve && (
                                <span className="rounded-full bg-surface-3 px-2 py-0.5 text-ink-3">
                                  {t("explorer.noReveBadge")}
                                </span>
                              )}
                              {!shortSession && !noReve && (
                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-emerald-400">
                                  {t("explorer.cleanBadge")}
                                </span>
                              )}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Recording X-Ray Drawer when clicking any row */}
            {inspectedKey && (
              <div className="mt-4 rounded-2xl border border-[var(--trail-b)]/35 bg-surface p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="text-[13px] font-semibold text-ink">
                    {t("explorer.xrayTitle", { id: inspectedKey.slice(0, 8) })}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setInspectedKey(null)}
                  >
                    {ts("close")}
                  </Button>
                </div>
                {detail.isPending && <Spinner />}
                {detail.data && (
                  <div className="grid gap-3 text-[12px] sm:grid-cols-3">
                    <div className="rounded-xl border border-hairline bg-surface-2/60 p-3">
                      <div className="font-semibold text-ink-2">
                        {t("explorer.sensorContact")}
                      </div>
                      <div className="mt-1.5 space-y-1">
                        {Object.entries(
                          detail.data.quality?.good_contact_by_channel ?? {}
                        ).map(([ch, share]) => (
                          <div key={ch} className="flex items-center gap-2">
                            <span className="w-10 font-mono text-[11px]">
                              {ch}
                            </span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                              <div
                                className="h-full rounded-full bg-emerald-400"
                                style={{
                                  width: `${Math.round(Number(share) * 100)}%`,
                                }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-ink-2">
                              {`${Math.round(Number(share) * 100)}%`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-hairline bg-surface-2/60 p-3">
                      <div className="font-semibold text-ink-2">
                        {t("explorer.signalHealth")}
                      </div>
                      <div className="mt-1.5 space-y-1 text-ink-2">
                        <div>
                          {t("explorer.windowsCount", {
                            n: detail.data.n_windows,
                          })}
                        </div>
                        {detail.data.quality?.artefact != null && (
                          <div>
                            {t("explorer.artefactShare", {
                              pct: Math.round(
                                detail.data.quality.artefact * 100
                              ),
                            })}
                          </div>
                        )}
                        {detail.data.superseded.length > 0 && (
                          <div className="text-amber-300">
                            {t("explorer.repeatedBlocks", {
                              n: detail.data.superseded.length,
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl border border-hairline bg-surface-2/60 p-3">
                      <div className="font-semibold text-ink-2">
                        {t("explorer.derivativesTitle")}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {(["raw", "clean", "features", "reve"] as const).map(
                          (dk) => (
                            <span
                              key={dk}
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                detail.data.recording.derivatives[dk]
                                  ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-300"
                                  : "border-hairline bg-surface-3 text-ink-3"
                              )}
                            >
                              {`${dk.toUpperCase()} ${detail.data.recording.derivatives[dk] ? "✓" : "—"}`}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Panel>
        )}
      </div>
      {modalMode && (
        <DatasetModal
          initialMode={modalMode}
          onClose={() => setModalMode(null)}
        />
      )}
    </div>
  );
}
