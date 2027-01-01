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
  cn,
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useErrorText } from "@console/components/useErrorText";
import type {
  BundleCompleteIn,
  ComputeTargetCreateIn,
  ComputeTargetOut,
  ComputeTargetVerifyOut,
  JobBundleOut,
  LabRun,
  RemoteRunSyncOut,
} from "./lib/types";
import { FreeResourcesGuide } from "./FreeResourcesGuide";
import { Modal } from "./shared";
import { useStudio } from "./StudioContext";

type ComputeKind = ComputeTargetCreateIn["kind"];

const COMPUTE_KINDS: readonly ComputeKind[] = [
  "drac_globus_slurm",
  "arbutus_https",
  "nsg_rest",
  "aws_batch",
  "ebrains_unicore",
];

const DRAC_CLUSTER_OPTIONS = [
  "narval",
  "rorqual",
  "fir",
  "nibi",
  "trillium",
  "beluga",
  "cedar",
] as const;

/**
 * Modal for managing and selecting Compute Targets:
 * - Lumentis Studio Cloud (fast inline CPU, default)
 * - Canada DRAC Slurm (Narval/Rorqual/Fir/Nibi/Trillium) via Globus Transfer + 1-line Duo sbatch
 * - Cloud HTTPS Worker (DRAC Arbutus RAS VM, NSF Jetstream2 VM, EU SURF/CSC VM)
 * - US Neuroscience Gateway (NSG-R on SDSC Expanse with $NEMARPATH OpenNeuro access)
 * - Amazon AWS Batch + S3
 * - Europe EBRAINS / Fenix / EuroHPC (UNICORE OIDC REST)
 */
export function ComputeRunnersModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("console.pipelineLab.studio.compute");
  const errorText = useErrorText();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, env, experiment, setExperiment } = useStudio();

  const [view, setView] = useState<"runners" | "free_guide">("runners");
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<ComputeKind>("drac_globus_slurm");
  const [name, setName] = useState("");
  // DRAC Slurm + Globus
  const [cluster, setCluster] = useState("narval");
  const [slurmAccount, setSlurmAccount] = useState("def-pi");
  const [sshUser, setSshUser] = useState("");
  const [scratchDir, setScratchDir] = useState("/scratch/researcher/lumentis");
  const [projectDatasetDir, setProjectDatasetDir] = useState("");
  const [globusEndpointId, setGlobusEndpointId] = useState("");
  const [globusToken, setGlobusToken] = useState("");
  const [gpus, setGpus] = useState("1");
  const [cpus, setCpus] = useState("8");
  const [memGb, setMemGb] = useState("32");
  const [walltime, setWalltime] = useState("01:00:00");
  // Arbutus / Cloud HTTPS VM
  const [endpointUrl, setEndpointUrl] = useState("");
  const [bearerToken, setBearerToken] = useState("");
  // NSG-R SDSC Expanse
  const [nsgUsername, setNsgUsername] = useState("");
  const [nsgPassword, setNsgPassword] = useState("");
  const [nsgAppkey, setNsgAppkey] = useState("");
  const [nemarAccession, setNemarAccession] = useState("ds004504");
  // AWS Batch
  const [awsRegion, setAwsRegion] = useState("ca-central-1");
  const [s3Bucket, setS3Bucket] = useState("");
  const [jobQueue, setJobQueue] = useState("");
  const [jobDefinition, setJobDefinition] = useState("");
  const [awsAccessKey, setAwsAccessKey] = useState("");
  const [awsSecretKey, setAwsSecretKey] = useState("");
  // EBRAINS UNICORE
  const [unicoreSiteUrl, setUnicoreSiteUrl] = useState("");
  const [ebrainsToken, setEbrainsToken] = useState("");

  const targets = useQuery({
    queryKey: ["studio-compute-targets", env],
    queryFn: () => client.get<ComputeTargetOut[]>("lab/compute-targets"),
    enabled: env !== null,
  });
  const list = Array.isArray(targets.data) ? targets.data : [];
  const activeTargetId = experiment.compute_target_id ?? null;

  const create = useMutation({
    mutationFn: () =>
      client.post<ComputeTargetOut>("lab/compute-targets", {
        name: name.trim() || t(`kinds.${kind}.short`),
        kind,
        config: {
          endpoint_url: endpointUrl.trim() || null,
          cluster,
          slurm_account: slurmAccount.trim() || "def-pi",
          ssh_user: sshUser.trim() || "researcher",
          scratch_dir: scratchDir.trim() || "/scratch/researcher/lumentis",
          project_dataset_dir: projectDatasetDir.trim() || null,
          globus_endpoint_id: globusEndpointId.trim() || null,
          gpus: Number(gpus) || 0,
          cpus: Number(cpus) || 8,
          mem_gb: Number(memGb) || 32,
          walltime: walltime.trim() || "01:00:00",
          aws_region: awsRegion.trim() || "ca-central-1",
          s3_bucket: s3Bucket.trim() || null,
          job_queue: jobQueue.trim() || null,
          job_definition: jobDefinition.trim() || null,
          nsg_url: "https://nsgr.sdsc.edu:8443/cipresrest/v1",
          nsg_tool: "PY_EXPANSE",
          nemar_accession: nemarAccession.trim() || null,
          unicore_site_url: unicoreSiteUrl.trim() || null,
        },
        secrets: {
          bearer_token: bearerToken.trim() || null,
          globus_transfer_token: globusToken.trim() || null,
          nsg_username: nsgUsername.trim() || null,
          nsg_password: nsgPassword.trim() || null,
          nsg_appkey: nsgAppkey.trim() || null,
          aws_access_key_id: awsAccessKey.trim() || null,
          aws_secret_access_key: awsSecretKey.trim() || null,
          ebrains_oidc_token: ebrainsToken.trim() || null,
        },
      } satisfies ComputeTargetCreateIn),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-compute-targets", env],
      });
      setExperiment({ ...experiment, compute_target_id: created.id });
      toast("success", t("createdToast", { name: created.name }));
      setAdding(false);
    },
  });

  const verify = useMutation({
    mutationFn: (id: string) =>
      client.post<ComputeTargetVerifyOut>(
        `lab/compute-targets/${id}/verify`,
        {}
      ),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-compute-targets", env],
      });
      toast(res.ok ? "success" : "error", res.detail);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => client.delete(`lab/compute-targets/${id}`),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-compute-targets", env],
      });
      if (experiment.compute_target_id === id) {
        setExperiment({ ...experiment, compute_target_id: null });
      }
    },
  });

  return (
    <Modal title={t("title")} onClose={onClose}>
      <div className="space-y-4">
        <div className="inline-flex rounded-full border border-hairline bg-surface-2 p-1 text-[12px]">
          <button
            type="button"
            onClick={() => setView("runners")}
            className={cn(
              "rounded-full px-3.5 py-1 font-medium transition-colors",
              view === "runners"
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-2 hover:text-ink"
            )}
          >
            {t("tabRunners")}
          </button>
          <button
            type="button"
            onClick={() => setView("free_guide")}
            className={cn(
              "rounded-full px-3.5 py-1 font-medium transition-colors",
              view === "free_guide"
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-2 hover:text-ink"
            )}
          >
            {t("tabFreeGuide")}
          </button>
        </div>

        {view === "free_guide" ? (
          <FreeResourcesGuide
            defaultKind="all"
            onPickComputeDriver={(pickedKind) => {
              setKind(pickedKind);
              setAdding(true);
              setView("runners");
            }}
          />
        ) : (
          <>
            <p className="text-[12.5px] leading-relaxed text-ink-2">
              {t("subtitle")}
            </p>

            {/* Active & Saved Compute Targets Shelf */}
            <div className="space-y-2">
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 transition-all",
                  activeTargetId === null
                    ? "border-emerald-500/45 bg-emerald-500/8"
                    : "border-hairline bg-surface-2/60"
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      {t("inlineBadge")}
                    </span>
                    <span className="text-[13px] font-semibold text-ink">
                      {t("inlineTitle")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-ink-2">
                    {t("inlineDesc")}
                  </p>
                </div>
                {activeTargetId === null ? (
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {t("selectedBadge")}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setExperiment({ ...experiment, compute_target_id: null })
                    }
                  >
                    {t("selectButton")}
                  </Button>
                )}
              </div>

              {list.map((target) => {
                const isSel = activeTargetId === target.id;
                return (
                  <div
                    key={target.id}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 transition-all",
                      isSel
                        ? "border-[var(--trail-b)]/55 bg-[var(--trail-b)]/10"
                        : "border-hairline bg-surface-2/60"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--trail-b)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--trail-b)]">
                          {t(`kinds.${target.kind}.region`)}
                        </span>
                        <span className="truncate text-[13px] font-semibold text-ink">
                          {target.name}
                        </span>
                        <span className="rounded-full border border-hairline px-2 py-0.5 text-[10px] text-ink-3">
                          {target.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-ink-2">
                        {t(`kinds.${target.kind}.short`)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSel ? (
                        <span className="rounded-full bg-[var(--trail-b)]/20 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                          {t("selectedBadge")}
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() =>
                            setExperiment({
                              ...experiment,
                              compute_target_id: target.id,
                            })
                          }
                        >
                          {t("selectButton")}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={verify.isPending}
                        onClick={() => verify.mutate(target.id)}
                      >
                        {t("verifyButton")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(target.id)}
                      >
                        {t("removeButton")}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {!adding ? (
              <Button variant="secondary" onClick={() => setAdding(true)}>
                {t("addResourceButton")}
              </Button>
            ) : (
              <div className="space-y-3 rounded-2xl border border-hairline-strong bg-surface-2/50 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13.5px] font-semibold text-ink">
                    {t("addHeading")}
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setAdding(false)}
                  >
                    {t("cancelButton")}
                  </Button>
                </div>

                <Field label={t("kindLabel")}>
                  <Select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as ComputeKind)}
                  >
                    {COMPUTE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {`${t(`kinds.${k}.region`)} · ${t(`kinds.${k}.short`)}`}
                      </option>
                    ))}
                  </Select>
                </Field>

                <p className="rounded-xl border border-hairline bg-surface/80 p-2.5 text-[11.5px] leading-relaxed text-ink-2">
                  {t(`kinds.${kind}.guide`)}
                </p>

                <Field label={t("nameLabel")}>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t(`kinds.${kind}.short`)}
                  />
                </Field>

                {kind === "drac_globus_slurm" && (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Field label={t("fields.cluster")}>
                        <Select
                          value={cluster}
                          onChange={(e) => setCluster(e.target.value)}
                        >
                          {DRAC_CLUSTER_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {`${c}.alliancecan.ca`}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label={t("fields.slurmAccount")}>
                        <Input
                          value={slurmAccount}
                          onChange={(e) => setSlurmAccount(e.target.value)}
                          placeholder="def-pi"
                        />
                      </Field>
                      <Field label={t("fields.sshUser")}>
                        <Input
                          value={sshUser}
                          onChange={(e) => setSshUser(e.target.value)}
                          placeholder="ccdb_username"
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={t("fields.scratchDir")}>
                        <Input
                          value={scratchDir}
                          onChange={(e) => setScratchDir(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.projectDatasetDir")}>
                        <Input
                          value={projectDatasetDir}
                          onChange={(e) => setProjectDatasetDir(e.target.value)}
                          placeholder="/project/def-pi/my_eeg_bids"
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <Field label={t("fields.gpus")}>
                        <Input
                          type="number"
                          min={0}
                          max={8}
                          value={gpus}
                          onChange={(e) => setGpus(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.cpus")}>
                        <Input
                          type="number"
                          min={1}
                          max={192}
                          value={cpus}
                          onChange={(e) => setCpus(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.memGb")}>
                        <Input
                          type="number"
                          min={4}
                          max={1024}
                          value={memGb}
                          onChange={(e) => setMemGb(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.walltime")}>
                        <Input
                          value={walltime}
                          onChange={(e) => setWalltime(e.target.value)}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={t("fields.globusEndpoint")}>
                        <Input
                          value={globusEndpointId}
                          onChange={(e) => setGlobusEndpointId(e.target.value)}
                          placeholder="Optional Globus endpoint UUID"
                        />
                      </Field>
                      <Field label={t("fields.globusToken")}>
                        <Input
                          type="password"
                          autoComplete="off"
                          value={globusToken}
                          onChange={(e) => setGlobusToken(e.target.value)}
                        />
                      </Field>
                    </div>
                  </>
                )}

                {kind === "arbutus_https" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={t("fields.endpointUrl")}>
                      <Input
                        type="url"
                        placeholder="https://my-arbutus-vm.cloud.computecanada.ca"
                        value={endpointUrl}
                        onChange={(e) => setEndpointUrl(e.target.value)}
                      />
                    </Field>
                    <Field label={t("fields.bearerToken")}>
                      <Input
                        type="password"
                        autoComplete="off"
                        value={bearerToken}
                        onChange={(e) => setBearerToken(e.target.value)}
                      />
                    </Field>
                  </div>
                )}

                {kind === "nsg_rest" && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("fields.nsgUsername")}>
                      <Input
                        value={nsgUsername}
                        onChange={(e) => setNsgUsername(e.target.value)}
                      />
                    </Field>
                    <Field label={t("fields.nsgPassword")}>
                      <Input
                        type="password"
                        autoComplete="off"
                        value={nsgPassword}
                        onChange={(e) => setNsgPassword(e.target.value)}
                      />
                    </Field>
                    <Field label={t("fields.nsgAppkey")}>
                      <Input
                        type="password"
                        autoComplete="off"
                        value={nsgAppkey}
                        onChange={(e) => setNsgAppkey(e.target.value)}
                      />
                    </Field>
                    <Field label={t("fields.nemarAccession")}>
                      <Input
                        value={nemarAccession}
                        onChange={(e) => setNemarAccession(e.target.value)}
                        placeholder="ds004504"
                      />
                    </Field>
                  </div>
                )}

                {kind === "aws_batch" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={t("fields.awsRegion")}>
                        <Input
                          value={awsRegion}
                          onChange={(e) => setAwsRegion(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.s3Bucket")}>
                        <Input
                          value={s3Bucket}
                          onChange={(e) => setS3Bucket(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.jobQueue")}>
                        <Input
                          value={jobQueue}
                          onChange={(e) => setJobQueue(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.jobDefinition")}>
                        <Input
                          value={jobDefinition}
                          onChange={(e) => setJobDefinition(e.target.value)}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={t("fields.awsAccessKey")}>
                        <Input
                          value={awsAccessKey}
                          onChange={(e) => setAwsAccessKey(e.target.value)}
                        />
                      </Field>
                      <Field label={t("fields.awsSecretKey")}>
                        <Input
                          type="password"
                          autoComplete="off"
                          value={awsSecretKey}
                          onChange={(e) => setAwsSecretKey(e.target.value)}
                        />
                      </Field>
                    </div>
                  </>
                )}

                {kind === "ebrains_unicore" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={t("fields.unicoreSiteUrl")}>
                      <Input
                        type="url"
                        placeholder="https://unicore.fz-juelich.de:8080/JUWELS/rest/core"
                        value={unicoreSiteUrl}
                        onChange={(e) => setUnicoreSiteUrl(e.target.value)}
                      />
                    </Field>
                    <Field label={t("fields.ebrainsToken")}>
                      <Input
                        type="password"
                        autoComplete="off"
                        value={ebrainsToken}
                        onChange={(e) => setEbrainsToken(e.target.value)}
                      />
                    </Field>
                  </div>
                )}

                {create.error && (
                  <ErrorBanner message={errorText(create.error)} />
                )}
                <Button
                  disabled={create.isPending}
                  onClick={() => create.mutate()}
                >
                  {create.isPending && <Spinner />}
                  {t("saveTargetButton")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/**
 * Live banner shown when a run was dispatched to DRAC Slurm, Arbutus Cloud, AWS Batch,
 * US Neuroscience Gateway (NSG-R), or Europe EBRAINS EuroHPC.
 */
export function RemoteRunBanner({ run }: { run: LabRun }) {
  const t = useTranslations("console.pipelineLab.studio.compute.banner");
  const toast = useToast();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const { client, env } = useStudio();
  const remote = (run.remote_job ?? null) as Record<string, unknown> | null;

  const sync = useMutation({
    mutationFn: () =>
      client.post<RemoteRunSyncOut>(`lab/runs/${run.id}/sync-remote`, {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["studio-run", env, run.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
    },
  });

  const downloadBundle = useMutation({
    mutationFn: () => client.get<JobBundleOut>(`lab/runs/${run.id}/bundle`),
    onSuccess: (pkg) => {
      const payload = JSON.stringify(pkg, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lumentis-drac-bundle-${String(run.id).slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  const uploadResult = useMutation({
    mutationFn: async (file: File) => {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      const resultObj =
        parsed.result && typeof parsed.result === "object"
          ? (parsed.result as Record<string, unknown>)
          : parsed;
      return client.post<LabRun>(`lab/runs/${run.id}/complete-bundle`, {
        result: resultObj,
      } satisfies BundleCompleteIn);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["studio-run", env, run.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["studio-runs", env] });
      toast("success", t("uploadedToast"));
    },
  });

  if (!remote && !run.compute_target_id) return null;
  const slurmCmd =
    typeof remote?.slurm_command === "string" ? remote.slurm_command : null;
  const targetName =
    typeof remote?.target_name === "string"
      ? remote.target_name
      : String(remote?.driver ?? "remote");
  const remoteStatus = String(remote?.remote_status ?? run.status);

  return (
    <div className="border-b border-[var(--trail-b)]/30 bg-[var(--trail-b)]/8 px-4 py-2.5 text-[12.5px] md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--trail-b)]/20 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
            {targetName}
          </span>
          <span className="font-mono text-[11.5px] text-ink-2">
            {remoteStatus}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {run.status !== "done" && (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={sync.isPending}
                onClick={() => sync.mutate()}
              >
                {sync.isPending && <Spinner />}
                {t("syncButton")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={downloadBundle.isPending}
                onClick={() => downloadBundle.mutate()}
              >
                {t("downloadBundle")}
              </Button>
              <label className="cursor-pointer rounded-full border border-hairline-strong bg-surface px-3 py-1 text-[12px] font-medium text-ink hover:bg-surface-2">
                <span>{t("uploadResult")}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadResult.mutate(f);
                  }}
                />
              </label>
            </>
          )}
        </div>
      </div>

      {slurmCmd && run.status !== "done" && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface/90 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-ink-2">
              {t("dracStepHint")}
            </div>
            <code className="mt-0.5 block truncate font-mono text-[11.5px] text-[var(--trail-b)]">
              {slurmCmd}
            </code>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard?.writeText(slurmCmd);
              toast("success", t("copiedToast"));
            }}
          >
            {t("copyCommand")}
          </Button>
        </div>
      )}

      {(sync.error || uploadResult.error) && (
        <div className="mt-2">
          <ErrorBanner message={errorText(sync.error ?? uploadResult.error)} />
        </div>
      )}
    </div>
  );
}
