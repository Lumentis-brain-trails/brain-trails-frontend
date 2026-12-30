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
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useErrorText } from "@console/components/useErrorText";
import { query } from "@console/lib/client";
import type { DatasetCreateIn, DatasetOut, Schemas } from "./lib/types";
import { parseTags } from "./lib/studio";
import { Modal, Panel } from "./shared";
import { useStudio } from "./StudioContext";

type Filters = NonNullable<Schemas["LabGraphExperimentIn"]["filters"]>;
type Recording = Schemas["EegRecordingOut"];
type DatasetKind = DatasetCreateIn extends { kind?: infer K }
  ? NonNullable<K>
  : never;
type Visibility = "private" | "shared" | "public";

const KINDS: DatasetKind[] = ["csv_table", "https_csv", "postgres_readonly"];
const VISIBILITIES: Visibility[] = ["private", "shared", "public"];

/** Connect an external table (CSV upload or paste, HTTPS CSV, read-only Postgres). */
function DatasetModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.cohort.dataset");
  const errorText = useErrorText();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, env, experiment, setExperiment } = useStudio();
  const [kind, setKind] = useState<DatasetKind>("csv_table");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [csvText, setCsvText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [postgresUri, setPostgresUri] = useState("");
  const [tableName, setTableName] = useState("");
  const [personCol, setPersonCol] = useState("person");
  const [labelCol, setLabelCol] = useState("label");
  const [sessionCol, setSessionCol] = useState("");
  const [featureCols, setFeatureCols] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [shareEmail, setShareEmail] = useState("");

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
        schema_map: {
          person_col: personCol || "person",
          label_col: labelCol || "label",
          session_col: sessionCol || null,
          feature_cols: parseTags(featureCols),
          table_name: kind === "postgres_readonly" ? tableName || null : null,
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
            <Field label={t("table")}>
              <Input
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
              />
            </Field>
          </>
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
  const { client, env, options, experiment, setExperiment } = useStudio();
  const [modalOpen, setModalOpen] = useState(false);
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
          {((datasets.data ?? []).length > 0 ||
            Boolean(experiment.dataset_id)) && (
            <Field label={ts("dataset")}>
              <Select
                value={experiment.dataset_id ?? ""}
                onChange={(e) =>
                  setExperiment({
                    ...experiment,
                    dataset_id: e.target.value || null,
                  })
                }
              >
                <option value="">{ts("datasetArchive")}</option>
                {(datasets.data ?? []).map((d) => (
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
      <Panel
        title={t("archiveTitle")}
        action={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            {t("connectDatabase")}
          </Button>
        }
      >
        {experiment.dataset_id && (
          <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink">
            {t("usingDataset")}
          </p>
        )}
        {archive.isPending && env !== null && <Spinner />}
        {archive.error && <ErrorBanner message={errorText(archive.error)} />}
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
                </tr>
              </thead>
              <tbody>
                {archive.data.map((r) => (
                  <tr key={r.key} className="border-t border-hairline">
                    <td className="py-1.5 pr-3 font-mono text-[12px]">
                      {r.person_key.slice(0, 8)}
                    </td>
                    <td className="py-1.5 pr-3">{r.month}</td>
                    <td className="py-1.5 pr-3">{r.protocol ?? "—"}</td>
                    <td className="py-1.5 pr-3">{r.blocks.length}</td>
                    <td className="py-1.5 pr-3">{r.device ?? "—"}</td>
                    <td className="py-1.5 pr-3">{r.quality ?? "—"}</td>
                    <td className="py-1.5 pr-3">
                      {r.duration_s != null
                        ? t("minutes", { m: Math.round(r.duration_s / 60) })
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {modalOpen && <DatasetModal onClose={() => setModalOpen(false)} />}
    </div>
  );
}
