"use client";
import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Braces, Check, ChevronDown, Clapperboard, EyeOff, FolderOpen, History, Layers, ListChecks, MapPin, Maximize, Minimize, PanelLeft, PanelRight, Redo2, Save, Search, SlidersHorizontal, Undo2, Weight, Workflow } from "lucide-react";
import {
  newProject,
  newScene,
  projectSchema,
  proofsSchema,
  delayedMirror,
  visualChoice,
  visualRotation,
  splitControl,
  appendComponent,
  adaptDailyLevel,
  adaptDuoChallenge,
  adaptHiddenTwin,
  paperStudioTemplate,
  draftFromDescription,
  validateProject,
  workshopCollection,
  inkDelivery,
  inkCutouts,
  depthDelivery,
  workshopProofs,
  inspectProofSeeds,
  ENGINE_VERSION,
  WIDTH,
  HEIGHT,
  stageCameras,
  type EngineProject,
  type EngineScene,
  type EngineObject,
  type EngineProof,
  type EngineWritable,
} from "@oddly/shared/engine";
import { CanvasEditor, Inspector } from "./CanvasEditor";
import { StudioMenu } from "./StudioMenu";
import { StudioDivider, StudioSideDock, useStudioDocks } from "./StudioDocks";
import { StudioObjectIcon, studioObjectType } from "./StudioObjectIcon";

import { CourseEditor } from "./CourseEditor";
import { SpatialTools } from "./SpatialTools";
import {
  button,
  field,
  panel,
  TextField,
  NumberField,
  Select,
  RefPicker,
  LogicEditor,
  freshId,
} from "./LogicEditor";

const inspectorPanels = {
  object: { title: "Object properties", icon: SlidersHorizontal },
  logic: { title: "Logic", icon: Workflow },
  course: { title: "Course", icon: MapPin },
  variables: { title: "Variables", icon: Braces },
  timeline: { title: "Timeline", icon: Clapperboard },
  physics: { title: "Physics", icon: Weight },
  versions: { title: "Versions", icon: History },
} as const;

type Head = { id: string; action: string; document: EngineProject; proofs: EngineProof[] };
type Remote = {
  id: string;
  head: Head;
  history: { id: string; action: string; actor: string; note: string; created_at: string }[];
  publications: { day: string; revision_id: string; active: boolean }[];
  today: string;
};
type Summary = { id: string; name: string; action: string };
const url = "/v1/admin/studio/engine";
async function request(path = "", body?: unknown) {
  const r = await fetch(url + path, {
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.message ?? "Studio request failed.");
  return data;
}

export default function EngineStudio() {
  const [project, setProject] = useState<EngineProject>(newProject),
    [proofs, setProofs] = useState<EngineProof[]>([]),
    [remote, setRemote] = useState<Remote | null>(null),
    [projects, setProjects] = useState<Summary[]>([]),
    [date, setDate] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [source, setSource] = useState("");
  const [sceneId, setSceneId] = useState("scene1"),
    [selected, setSelected] = useState<string | undefined>(),
    [tab, setTab] = useState<keyof typeof inspectorPanels>("object"),
    [prompt, setPrompt] = useState(""),
    [duoKind, setDuoKind] = useState<"circuit" | "mirror" | "rule" | "words">("circuit"),
    [duoSeed, setDuoSeed] = useState(12345),
    [drawer, setDrawer] = useState<"tools" | "inspector" | null>(null),
    [assetsOpen, setAssetsOpen] = useState(false),
    [projectOpen, setProjectOpen] = useState(false),
    [toolDock, setToolDock] = useState<HTMLDivElement | null>(null),
    [insertDock, setInsertDock] = useState<HTMLDivElement | null>(null),
    [libraryDock, setLibraryDock] = useState<HTMLDivElement | null>(null),
    [objectQuery, setObjectQuery] = useState(""),
    [aiAvailable, setAiAvailable] = useState(false),
    [localAi, setLocalAi] = useState<{ ready: boolean; model: string } | null>(null),
    [generating, setGenerating] = useState(false),
    [past, setPast] = useState<EngineProject[]>([]),
    [future, setFuture] = useState<EngineProject[]>([]);
  const [loadedLocal, setLoadedLocal] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenAvailable, setFullscreenAvailable] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const docks = useStudioDocks();
  useEffect(() => {
    setFullscreenAvailable(document.fullscreenEnabled);
    const change = () => setFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  const fileRef = useRef<HTMLInputElement>(null),
    componentRef = useRef<HTMLInputElement>(null),
    scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!,
    object = scene.objects.find((o) => o.id === selected);
  const dirty =
    !remote ||
    JSON.stringify([remote.head.document, remote.head.proofs]) !==
      JSON.stringify([project, proofs]);
  async function localStatus() {
    if (location.origin !== "http://127.0.0.1:3138") return null;
    const response = await fetch("/api/studio-local", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return null;
    const status = await response.json();
    setLocalAi({ ready: status.ready === true, model: status.model });
    return status;
  }
  const refresh = useCallback(async () => {
    try {
      const d = await request();
      setProjects(d.projects);
      setDate((v) => v || d.today);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void localStatus().then((status) => {
      if (status?.local) return;
      void refresh();
      request("/generation")
        .then((d) => setAiAvailable(d.available === true))
        .catch(() => {});
    });
    try {
      const saved = JSON.parse(localStorage.getItem("ometwin-engine-draft-new") ?? "null");
      const parsed = projectSchema.safeParse(saved?.project);
      if (saved?.base === null && parsed.success) {
        setProject(parsed.data);
        setSceneId(parsed.data.entry);
        setProofs(proofsSchema.safeParse(saved.proofs).data ?? []);
        setMessage("Unsaved local draft restored.");
      }
    } catch {}
    setLoadedLocal(true);
  }, [refresh]);
  useEffect(() => {
    if (!dirty || !loadedLocal) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    try {
      localStorage.setItem(
        "ometwin-engine-draft-" + (remote?.id ?? "new"),
        JSON.stringify({ base: remote?.head.id ?? null, project, proofs })
      );
    } catch {}
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, loadedLocal, project, proofs, remote?.id, remote?.head.id]);
  function commit(next: EngineProject) {
    setPast((h) => [...h.slice(-19), project]);
    setFuture([]);
    setProject(next);
    setProofs([]);
  }
  function template(next: EngineProject) {
    commit(next);
    setSceneId(next.entry);
    setSelected(next.scenes[0]?.objects[0]?.id);
  }
  function editScene(patch: Partial<EngineScene>) {
    commit({
      ...project,
      scenes: project.scenes.map((s) => (s.id === scene.id ? { ...s, ...patch } : s)),
    });
  }
  function editObject(patch: Partial<EngineObject>) {
    if (!object) return;
    const dx = patch.x === undefined ? 0 : patch.x - object.x,
      dy = patch.y === undefined ? 0 : patch.y - object.y;
    editScene({
      objects: scene.objects.map((o) =>
        o.id === object.id
          ? { ...o, ...patch }
          : o.group === object.id
            ? {
                ...o,
                x: Math.max(0, Math.min(WIDTH, o.x + dx)),
                y: Math.max(0, Math.min(HEIGHT, o.y + dy)),
              }
            : o
      ),
    });
  }
  function undo() {
    if (!past.length) return;
    setFuture((f) => [project, ...f]);
    setProject(past.at(-1)!);
    setPast((h) => h.slice(0, -1));
    setProofs([]);
  }
  function redo() {
    if (!future.length) return;
    setPast((p) => [...p, project]);
    setProject(future[0]!);
    setFuture((f) => f.slice(1));
    setProofs([]);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "z" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function restoreLocal() {
    try {
      const stored = JSON.parse(
        localStorage.getItem("ometwin-engine-draft-" + (remote?.id ?? "new")) ?? "null"
      );
      if (stored?.project && stored.base === (remote?.head.id ?? null)) {
        setProject(stored.project);
        setProofs(stored.proofs ?? []);
        setSceneId(stored.project.entry);
        setSelected(undefined);
        setMessage("Local draft restored.");
      }
    } catch {
      setMessage("Local draft unavailable.");
    }
  }
  async function load(id: string) {
    if (
      dirty &&
      remote &&
      !window.confirm("Open another project? Your current draft is saved locally.")
    )
      return;
    setBusy(true);
    try {
      const d: Remote = await request("/" + id);
      let saved: { project: EngineProject; proofs: EngineProof[] } | null = null;
      try {
        const local = JSON.parse(localStorage.getItem("ometwin-engine-draft-" + id) ?? "null");
        if (
          local?.base === d.head.id &&
          local.project &&
          window.confirm("Restore the local unsaved draft?")
        )
          saved = local;
      } catch {}
      setRemote(d);
      setProject(saved?.project ?? d.head.document);
      setProofs(saved?.proofs ?? d.head.proofs);
      setSceneId((saved?.project ?? d.head.document).entry);
      setSelected(undefined);
      setPast([]);
      setFuture([]);
      setDate(d.today);
      setMessage("Project opened.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(action: "draft" | "approve" | "publish" | "rollback" | "retire") {
    if (localAi) {
      setMessage(
        "This draft is saved on this device. Export JSON, then import it in deployed Studio to publish."
      );
      return;
    }
    setBusy(true);
    try {
      let id = remote?.id;
      if (!remote) {
        if (action !== "draft") throw Error("Save the project first.");
        const created = await request("", { document: project, proofs });
        id = created.id;
        try {
          localStorage.removeItem("ometwin-engine-draft-new");
        } catch {}
      } else {
        if ((action === "approve" || action === "publish") && dirty)
          throw Error("Save the current draft first.");
        const cmd = {
          action,
          base: remote.head.id,
          note,
          ...(action === "draft"
            ? { document: project, proofs }
            : action === "rollback"
              ? { revision: source, day: date }
              : action === "publish" || action === "retire"
                ? { day: date }
                : {}),
        };
        await request("/" + id, cmd);
      }
      const d: Remote = await request("/" + id);
      setRemote(d);
      setProject(d.head.document);
      setProofs(d.head.proofs);
      try {
        localStorage.removeItem("ometwin-engine-draft-" + id);
      } catch {}
      setMessage(action === "publish" ? `Published for ${date}.` : `${action} saved.`);
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function validate() {
    setBusy(true);
    try {
      const r = localAi
        ? validateProject(project, proofs)
        : await request("/validate", { document: project, proofs });
      setMessage(
        r.errors.length
          ? r.errors.join(" · ")
          : `${localAi ? "Studio" : "Server"} validated ${r.results.length} winning replay(s).`
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function exportFile() {
    const link = document.createElement("a"),
      blob = URL.createObjectURL(
        new Blob([JSON.stringify({ document: project, proofs }, null, 2)], {
          type: "application/json",
        })
      );
    link.href = blob;
    link.download = `${project.name.replace(/[^a-z0-9]+/gi, "-")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(blob), 1000);
  }
  async function importFile(file: File) {
    try {
      if (file.size > 700000) throw Error("File too large.");
      const data = JSON.parse(await file.text()),
        parsed = projectSchema.safeParse(data.document ?? data);
      if (!parsed.success) {
        const raw = data.level ?? data.document ?? data;
        template(
          raw.game === "duo"
            ? adaptDuoChallenge(raw)
            : typeof raw.kind === "number"
              ? adaptHiddenTwin(raw)
              : adaptDailyLevel(raw)
        );
        setMessage("Legacy game imported as editable Workshop practice.");
        return;
      }
      template(parsed.data);
      const portable = proofsSchema.safeParse(data.proofs);
      const verified =
        portable.success &&
        portable.data.length > 0 &&
        !validateProject(parsed.data, portable.data).errors.length;
      if (verified) setProofs(portable.data);
      setMessage(
        verified
          ? "Editable draft imported with verified playtest proof."
          : "Editable scene imported. Record fresh proofs."
      );
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  const currentPanel = inspectorPanels[tab];
  const PanelIcon = currentPanel.icon;
  const hierarchy = docks.divider("hierarchy");
  const inspector = docks.divider("inspector");
  const assets = docks.divider("assets");
  function toggleSide(side: "hierarchy" | "inspector") {
    if (docks.compact) {
      setDrawer(null);
      document.getElementById(side === "hierarchy" ? "studio-toggle-tools" : "studio-toggle-inspector")?.focus();
    } else {
      docks.setCollapsed(side, !docks.collapsed[side]);
    }
  }
  return (
    <div ref={workspace} className="studio-workbench" data-drawer={drawer ?? "none"} data-panel={tab}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (projectOpen) setProjectOpen(false);
        else if (drawer) setDrawer(null);
      }}>
      <header className="studio-command">
        <Link className="studio-command-icon studio-icon" href="/studio" aria-label="Exit Game Engine" title="Back to Playground Studio">
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <div className="studio-identity">
          <h1>Game engine</h1>
          <span className="truncate">{project.name}</span>
        </div>
        <nav className="studio-menu-bar" aria-label="Game Engine commands">
          <button className="studio-menu-trigger" aria-expanded={projectOpen} onClick={() => setProjectOpen(!projectOpen)}>
            <FolderOpen size={15} aria-hidden="true" /> Project <ChevronDown size={12} aria-hidden="true" />
          </button>
          <div ref={setInsertDock} />
          <StudioMenu label="Workspace">
            <nav aria-label="Editor panels">
              {(Object.keys(inspectorPanels) as (keyof typeof inspectorPanels)[]).map((panelName) => {
                const { title, icon: Icon } = inspectorPanels[panelName];
                return (
                  <button key={panelName} aria-pressed={tab === panelName} onClick={() => {
                    setTab(panelName);
                    if (docks.compact) setDrawer("inspector");
                    else docks.setCollapsed("inspector", false);
                  }}>
                    <Icon size={16} strokeWidth={1.65} aria-hidden="true" /> {panelName === "object" ? "Object" : title}
                  </button>
                );
              })}
            </nav>
          </StudioMenu>
        </nav>
        <div className="studio-command-actions">
          <button id="studio-toggle-tools" className={button + " studio-icon studio-drawer-button"} aria-label="Toggle tools"
            aria-controls="studio-panel-hierarchy" aria-expanded={drawer === "tools"}
            onClick={() => setDrawer(drawer === "tools" ? null : "tools")}><PanelLeft size={18} aria-hidden="true" /></button>
          <button id="studio-toggle-inspector" className={button + " studio-icon studio-drawer-button"} aria-label="Toggle inspector"
            aria-controls="studio-panel-inspector" aria-expanded={drawer === "inspector"}
            onClick={() => setDrawer(drawer === "inspector" ? null : "inspector")}><PanelRight size={18} aria-hidden="true" /></button>
          {fullscreenAvailable && <button className="studio-command-icon studio-icon studio-fullscreen-button"
            aria-label={fullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"} aria-pressed={fullscreen}
            title={fullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
            onClick={async () => {
              try {
                if (fullscreen) await document.exitFullscreen();
                else await workspace.current?.requestFullscreen();
              } catch { setMessage("Browser fullscreen could not be opened."); }
            }}>
            {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
          </button>}
          <button className="studio-command-icon studio-icon" disabled={!past.length} onClick={undo} aria-label="Undo" title="Undo">
            <Undo2 size={16} aria-hidden="true" />
          </button>
          <button className="studio-command-icon studio-icon" disabled={!future.length} onClick={redo} aria-label="Redo" title="Redo">
            <Redo2 size={16} aria-hidden="true" />
          </button>
          <button className="studio-command-icon studio-icon" disabled={busy} onClick={() => save("draft")} aria-label="Save draft" title="Save draft">
            <Save size={17} aria-hidden="true" />
          </button>
          <button className="studio-command-icon studio-icon" disabled={busy} onClick={validate}
            aria-label={localAi ? "Validate draft" : "Validate on server"} title={localAi ? "Validate draft" : "Validate on server"}>
            <Check size={18} aria-hidden="true" />
          </button>
          <StudioMenu label="Review" icon={<ListChecks size={17} aria-hidden="true" />}><button disabled={busy || !proofs.length} onClick={() => {
            const checked = validateProject(project, proofs);
            if (checked.errors.length) {
              setMessage(checked.errors[0]!);
              return;
            }
            const results = inspectProofSeeds(project, proofs);
            const failed = results.filter((row) => !row.passed);
            setMessage(failed.length
              ? `Recorded route passed ${results.length - failed.length}/${results.length} seeds. Retest seeds ${failed.map((row) => row.seed).join(", ")}.`
              : "Recorded route passed all 8 seeds.");
          }}>Check seed variations</button></StudioMenu>
        </div>
      </header>
      <div className="studio-status">
        <p role="status">
          {message ||
            `${remote?.head.action ?? "Local draft"}${dirty ? " · unsaved" : ""} · Engine v${ENGINE_VERSION}`}
        </p>
      </div>
      <section className="studio-project-panel" aria-label="Project setup" hidden={!projectOpen}>
        <div className="studio-pane-heading">
          <strong>Project setup</strong>
          <button className={button} onClick={() => setProjectOpen(false)}>Close project setup</button>
        </div>
      <section className={panel + " grid sm:grid-cols-2 xl:grid-cols-4 gap-3 !space-y-0"}>
        <Select
          label="Project"
          value={remote?.id ?? ""}
          items={[
            { value: "", label: "New project" },
            ...projects.map((p) => ({ value: p.id, label: p.name })),
          ]}
          onChange={(v) => {
            if (v) void load(v);
            else {
              setRemote(null);
              template(newProject());
            }
          }}
        />
        <TextField
          label="Game name"
          value={project.name}
          max={60}
          onChange={(name) => commit({ ...project, name })}
        />
        <Select
          label="Game mode"
          value={project.live ? "live" : project.mode}
          items={[
            { value: "solo", label: "Solo" },
            { value: "duo", label: "Asynchronous Twin" },
            { value: "live", label: "Live shared Twin" },
          ]}
          onChange={(mode) =>
            commit({
              ...project,
              mode: mode === "solo" ? "solo" : "duo",
              ranked: mode === "solo" ? project.ranked : false,
              edition: mode === "solo" ? project.edition : undefined,
              live: mode === "live",
              partyRace: mode === "live" ? undefined : project.partyRace,
              soloPractice: mode === "duo" ? project.soloPractice : undefined,
              shareReplay: mode === "duo" ? project.shareReplay : undefined,
            })
          }
        />
        {project.mode === "solo" && (
          <Select label="Publish to" value={project.edition ?? "workshop"}
            items={[{ value: "workshop", label: "Workshop" }, { value: "sprint", label: "Mind Sprint daily" }, { value: "perception", label: "Twin Perception daily" }]}
            onChange={(edition) => commit({ ...project, edition: edition === "workshop" ? undefined : (edition as "sprint" | "perception"), featured: edition === "workshop" ? project.featured : undefined, partyRace: edition === "workshop" ? project.partyRace : undefined })} />
        )}
        <details className="col-span-full">
          <summary className="inline-flex cursor-pointer min-h-11 items-center gap-2 font-semibold text-sm text-violet">
            Project settings
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2">
        {project.edition && (
          <Select label="Puzzle category" value={project.category ?? "mixed"}
            items={["mixed", "logic", "memory", "spatial", "observation"]}
            onChange={(category) => commit({ ...project, category: category as EngineProject["category"] })} />
        )}
        {project.mode === "solo" && !project.edition && (
          <label className="min-h-11 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!project.ranked}
              onChange={(e) => commit({ ...project, ranked: e.target.checked })}
            />
            Ranked edition · one attempt per player per Drop
          </label>
        )}
        {!project.edition && (
          <label className="min-h-11 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!project.featured}
              onChange={(e) => commit({ ...project, featured: e.target.checked })} />
            Eligible for the rotating Today feature
          </label>
        )}
        {!project.edition && !project.live && (
          <label className="min-h-11 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={project.partyRace ?? !!project.featured}
              onChange={(e) => commit({ ...project, partyRace: e.target.checked })} />
            Offer this board as a Workshop Race
          </label>
        )}
        {project.mode === "duo" && !project.live && (
          <>
            <label className="min-h-11 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!project.soloPractice}
                onChange={(e) => commit({ ...project, soloPractice: e.target.checked })} />
              Allow solo practice
            </label>
            <label className="min-h-11 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!project.shareReplay}
                onChange={(e) => commit({ ...project, shareReplay: e.target.checked })} />
              Reveal both replays after both finish
            </label>
            <Select
              label="Shared win condition"
              value={project.duoGoal?.kind ?? "both-win"}
              items={[
                { value: "both-win", label: "Both solve" },
                { value: "same-outcome", label: "Both solve, same stamp" },
                { value: "different-outcome", label: "Both solve, different stamps" },
                { value: "combined-score", label: "Both solve, combined score" },
              ]}
              onChange={(kind) =>
                commit({ ...project, duoGoal: { kind, target: project.duoGoal?.target ?? 80 } })
              }
            />
            {project.duoGoal?.kind === "combined-score" && (
              <NumberField
                label="Combined target score"
                value={project.duoGoal.target}
                min={0}
                max={100}
                onChange={(target) =>
                  commit({ ...project, duoGoal: { kind: "combined-score", target } })
                }
              />
            )}
          </>
        )}
        <NumberField
          label="Time budget (ticks)"
          value={project.maxTicks}
          min={20}
          max={1200}
          onChange={(maxTicks) => commit({ ...project, maxTicks })}
        />
        <div className="sm:col-span-2">
          <TextField
            label="Game description"
            value={project.description}
            max={240}
            onChange={(description) => commit({ ...project, description })}
          />
        </div>
        <NumberField
          label="Puzzle seed"
          value={project.seed}
          min={0}
          max={2147483647}
          onChange={(seed) => commit({ ...project, seed })}
        />
          </div>
        </details>
        <div className="col-span-full flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <button className={button} onClick={exportFile}>
            Export
          </button>
          <button className={button} onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <button className={button} onClick={restoreLocal}>
            Restore draft
          </button>
          <input
            type="file"
            hidden
            ref={fileRef}
            accept=".json"
            onChange={(e) => {
              if (e.target.files?.[0]) void importFile(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </div>
      </section>
      <section className={panel}>
        <h2 className="font-bold">Template library</h2>
        <div className="space-y-2 rounded-control border border-line p-3">
          <h3 className="font-bold">OmeTwin original games</h3>
          <p className="text-sm text-tx2">Open an editable course with a winning playtest for each seat.</p>
          <div className="flex flex-wrap gap-2">
            {workshopCollection.map((game, index) => {
              const document = game.create();
              return (
                <button key={game.id} className={button} onClick={() => {
                  setRemote(null);
                  template(document);
                  setProofs(workshopProofs(document, index));
                  setMessage("Editable project opened with two verified playtest routes.");
                }}>{document.name}</button>
              );
            })}
          </div>
        </div>
        <details className="space-y-2 border border-line rounded-m p-3">
          <summary className="min-h-11 cursor-pointer font-bold">Import a Daily Duo recipe</summary>
          <div className="grid sm:grid-cols-3 gap-2 items-end">
            <Select
              label="Duo mechanic"
              value={duoKind}
              items={["circuit", "mirror", "rule", "words"]}
              onChange={setDuoKind}
            />
            <NumberField
              label="Duo seed"
              value={duoSeed}
              min={0}
              max={4294967295}
              onChange={setDuoSeed}
            />
            <button
              className={button}
              onClick={() => {
                template(adaptDuoChallenge({ game: "duo", kind: duoKind, seed: duoSeed }));
                setMessage("Duo recipe imported into two editable role boards.");
              }}
            >
              Import Duo recipe
            </button>
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => template(delayedMirror())}>
            Delayed mirror
          </button>
          <button className={button} onClick={() => template(visualChoice())}>
            Odd symbol
          </button>
          <button className={button} onClick={() => { setRemote(null); template(inkDelivery()); }}>
            Ink delivery
          </button>
          <button className={button} onClick={() => { setRemote(null); template(inkCutouts()); }}>
            Moving ink starter
          </button>
          <button className={button} onClick={() => { setRemote(null); template(depthDelivery()); }}>
            The third aisle
          </button>
          <button className={button} onClick={() => template(paperStudioTemplate("sprint", duoSeed))}>Mind Sprint edition</button>
          <button className={button} onClick={() => template(paperStudioTemplate("perception", duoSeed + 1))}>Twin Perception edition</button>
          <button className={button} onClick={() => template(visualRotation())}>
            Paper rotation
          </button>
          <button
            className={button}
            onClick={() =>
              template({ ...visualChoice(), mode: "duo", name: "Twin symbol challenge" })
            }
          >
            Two-player template
          </button>
          <button className={button} onClick={() => template(splitControl())}>
            Live split control
          </button>
          <Link href="/studio" className={button}>
            Hidden Twin editions
          </Link>
          <Link href="/studio/daily" className={button}>
            Ghost & Perception editors
          </Link>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[180px]">
            <TextField label="Describe a game" value={prompt} max={1500} onChange={setPrompt} />
          </div>
          <button
            className={button}
            disabled={!prompt.trim()}
            onClick={() => template(draftFromDescription(prompt))}
          >
            Create editable starter
          </button>
        </div>
        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="font-bold">AI game designer</h3>
          <p className="text-xs text-tx2">
            {localAi
              ? localAi.ready
                ? "Qwen runs on this laptop's CPU. Edit your draft here, then export JSON to import it into deployed Studio."
                : "Ollama or the local model is offline. Start the local Studio launcher, then check again."
              : aiAvailable
                ? "Generate an original editable project from your description. Test the draft before approval."
                : "Use the local Studio launcher to generate drafts on your laptop. Import the exported JSON here when you're ready."}
          </p>
          {localAi && !localAi.ready && (
            <button className={button} onClick={() => void localStatus()}>
              Check Ollama
            </button>
          )}
          {!localAi && !aiAvailable && (
            <a className={button} href="http://127.0.0.1:3138/studio/engine">
              Open local Studio
            </a>
          )}
          <button
            className={button}
            disabled={
              !(localAi ? localAi.ready : aiAvailable) || generating || prompt.trim().length < 5
            }
            onClick={async () => {
              setGenerating(true);
              try {
                if (localAi) {
                  const r = await fetch("/api/studio-local", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ prompt }),
                  });
                  const data = await r.json();
                  if (!r.ok) throw Error(data.message);
                  template(data.document);
                  setProofs(data.proofs);
                  setMessage(
                    "Local draft generated and playtested. Edit it or export JSON for deployed Studio."
                  );
                } else {
                  const data = await request("/generate", { prompt });
                  template(data.document);
                  setMessage("AI draft generated. Review rules and record a winning proof.");
                }
              } catch (e) {
                setMessage((e as Error).message);
              } finally {
                setGenerating(false);
              }
            }}
          >
            {generating
              ? "Designing game…"
              : localAi
                ? "Generate with local Ollama"
                : "Generate AI draft"}
          </button>
        </div>
      </section>
      </section>
      <div className="studio-docks" ref={docks.surface}
        data-hierarchy-collapsed={!docks.compact && docks.collapsed.hierarchy}
        data-inspector-collapsed={!docks.compact && docks.collapsed.inspector}
        style={{
          "--studio-hierarchy-size": `${hierarchy.value}px`,
          "--studio-inspector-size": `${inspector.value}px`,
          "--studio-assets-size": `${assets.value}px`,
        } as React.CSSProperties}>
        <div className="studio-rail" ref={setToolDock} />
        <StudioSideDock side="hierarchy" label="Scene and object library" divider={hierarchy}
          collapsed={!docks.compact && docks.collapsed.hierarchy} toggle={() => toggleSide("hierarchy")}
          title={<><h2><Layers size={15} aria-hidden="true" /> Hierarchy</h2><span>{scene.objects.length}</span></>}>
          <label className="studio-hierarchy-search"><Search size={15} aria-hidden="true" />
            <input type="search" aria-label="Search scene objects" placeholder="Find an object" value={objectQuery}
              onChange={(event) => setObjectQuery(event.target.value)} />
          </label>
          <section className="studio-object-list" aria-label="Scene objects">
            {[...scene.objects]
              .filter((item) => item.name.toLowerCase().includes(objectQuery.trim().toLowerCase()))
              .sort((a, b) => b.layer - a.layer)
              .map((o) => {
                const type = studioObjectType(o, project.assets);
                return (
                  <button
                    key={o.id}
                    className="studio-object-row"
                    aria-pressed={o.id === selected}
                    onClick={() => { setSelected(o.id); setTab("object"); }}
                  >
                    <span className="studio-object-glyph">
                      <StudioObjectIcon shape={o.shape} mesh={o.mesh} importedCharacter={type === "character" && !o.mesh} />
                    </span>
                    <span className="studio-object-caption"><span className="truncate">{o.name}</span><small aria-hidden="true">{type}</small></span>
                    <span className="studio-object-meta" aria-hidden="true">
                      {!o.visible && <EyeOff size={13} />}
                      <span title={`Layer ${o.layer}`}>{o.layer}</span>
                    </span>
                  </button>
                );
              })}
          </section>
          <section className={panel}>
            <div className="flex justify-between gap-1 items-center">
              <h2 className="font-bold">Scenes</h2>
              <button
                className={button + " !px-2"}
                disabled={project.scenes.length >= 8}
                onClick={() => {
                  const s = newScene(freshId("scene"));
                  commit({ ...project, scenes: [...project.scenes, s] });
                  setSceneId(s.id);
                  setSelected(undefined);
                }}
              >
                + Scene
              </button>
            </div>
            {project.scenes.map((s) => (
              <button
                key={s.id}
                className={button + " w-full !justify-start text-left break-words"}
                aria-pressed={s.id === scene.id}
                onClick={() => {
                  setSceneId(s.id);
                  setSelected(undefined);
                }}
              >
                {s.id === project.entry ? "▶" : "○"} {s.name}
              </button>
            ))}
            <button className={button + " w-full"} onClick={() => componentRef.current?.click()}>
              Import reusable component
            </button>
            <input
              ref={componentRef}
              hidden
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  if (file.size > 700000) throw Error("Component file exceeds project limits.");
                  const raw = JSON.parse(await file.text());
                  const component = projectSchema.parse(raw.document ?? raw);
                  const result = appendComponent(
                    project,
                    component,
                    "c" + crypto.randomUUID().replace(/-/g, "").slice(0, 8)
                  );
                  commit(result.document);
                  setSceneId(result.entry);
                  setSelected(undefined);
                  setMessage("Component imported. Connect its entry scene using a Scene action.");
                } catch (error) {
                  setMessage((error as Error).message.slice(0, 400));
                }
              }}
            />
            <button
              className={button + " w-full"}
              disabled={project.scenes.length >= 8}
              onClick={() => {
                const clone = structuredClone(scene);
                const old = clone.id;
                clone.id = freshId("scene");
                clone.name = (clone.name + " copy").slice(0, 50);
                for (const rule of clone.rules)
                  for (const action of rule.actions)
                    if (action.kind === "scene" && action.scene === old) action.scene = clone.id;
                commit({ ...project, scenes: [...project.scenes, clone] });
                setSceneId(clone.id);
                setSelected(undefined);
              }}
            >
              Duplicate scene
            </button>
            <TextField
              label="Scene name"
              value={scene.name}
              max={50}
              onChange={(name) => editScene({ name })}
            />
            <button
              className={button + " w-full"}
              disabled={scene.id === project.entry}
              onClick={() => commit({ ...project, entry: scene.id })}
            >
              Set entry
            </button>
            <button
              className={button + " w-full"}
              disabled={project.scenes.length === 1 || scene.id === project.entry}
              onClick={() =>
                commit({ ...project, scenes: project.scenes.filter((s) => s.id !== scene.id) })
              }
            >
              Delete scene
            </button>
          </section>
        </StudioSideDock>
        <div className="studio-viewport">
          <CanvasEditor
            project={project}
            scene={scene}
            selected={selected}
            select={(id) => { setSelected(id); if (id) setTab("object"); }}
            toolDock={toolDock}
            insertDock={insertDock}
            libraryDock={libraryDock}
            commit={commit}
            proofs={proofs}
            onProof={(proof) => {
              setProofs((p) => [...p.filter((x) => x.role !== proof.role), proof]);
              setMessage(`Winning proof recorded for player ${proof.role + 1}.`);
            }}
            onMessage={setMessage}
          />
          <div className="studio-bottom-dock">
            {assetsOpen && <StudioDivider {...assets} />}
            <details className="studio-assets" onToggle={(event) => setAssetsOpen(event.currentTarget.open)}>
              <summary><FolderOpen size={15} aria-hidden="true" /> Assets and scene settings
                <ChevronDown size={15} className="studio-assets-chevron" aria-hidden="true" />
              </summary>
              <div id="studio-panel-assets" ref={setLibraryDock} className="studio-assets-content" />
            </details>
          </div>
        </div>
        <StudioSideDock side="inspector" label="Inspector workspace" divider={inspector}
          collapsed={!docks.compact && docks.collapsed.inspector} toggle={() => toggleSide("inspector")}
          title={<h2><PanelIcon size={15} aria-hidden="true" /> {currentPanel.title}</h2>}>
          {tab === "object" ? (
          <Inspector
            o={object}
            s={scene}
            p={project}
            change={editObject}
            duplicate={() => {
              if (object && scene.objects.length < 48) {
                const clone = {
                  ...object,
                  id: freshId("object"),
                  name: (object.name + " copy").slice(0, 40),
                  x: Math.min(WIDTH, object.x + 20),
                  y: Math.min(HEIGHT, object.y + 20),
                  group: undefined,
                };
                editScene({ objects: [...scene.objects, clone] });
                setSelected(clone.id);
              }
            }}
            remove={() => {
              if (object) {
                editScene({
                  objects: scene.objects
                    .filter((o) => o.id !== object.id)
                    .map((o) => (o.group === object.id ? { ...o, group: undefined } : o)),
                });
                setSelected(undefined);
              }
            }}
          />
          ) : (
          <section className={panel}>
        {tab === "course" && <CourseEditor key={scene.id} project={project} scene={scene} commit={commit} />}
        {tab === "logic" && (
          <LogicEditor project={project} scene={scene} update={(rules) => editScene({ rules })} />
        )}
        {tab === "variables" && (
          <div className="space-y-2">
            <button
              className={button}
              disabled={project.variables.length >= 24}
              onClick={() =>
                commit({
                  ...project,
                  variables: [
                    ...project.variables,
                    { id: freshId("variable"), name: "Counter", initial: 0 },
                  ],
                })
              }
            >
              + Variable
            </button>
            {project.variables.map((v) => (
              <div key={v.id} className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                <TextField
                  label="Variable name"
                  value={v.name}
                  max={40}
                  onChange={(name) =>
                    commit({
                      ...project,
                      variables: project.variables.map((x) => (x.id === v.id ? { ...x, name } : x)),
                    })
                  }
                />
                <NumberField
                  label="Initial value"
                  value={v.initial}
                  onChange={(initial) =>
                    commit({
                      ...project,
                      variables: project.variables.map((x) =>
                        x.id === v.id ? { ...x, initial } : x
                      ),
                    })
                  }
                />
                <button
                  className={button}
                  onClick={() =>
                    commit({
                      ...project,
                      variables: project.variables.filter((x) => x.id !== v.id),
                      difficulty: project.difficulty && { ...project.difficulty, presets: project.difficulty.presets.map((preset) => ({ ...preset,
                        variables: Object.fromEntries(Object.entries(preset.variables).filter(([id]) => id !== v.id)),
                      })) },
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        {tab === "physics" && (
          <div className="space-y-3">
            <section className="space-y-2 rounded-control border border-line p-3">
              <h3 className="font-bold">3D stage</h3>
              <p className="text-sm text-tx2">Choose a perspective camera, place meshes in three axes and connect rules to movement or box collisions.</p>
              <button className={button} disabled={scene.objects.some((item) => item.characterClip !== undefined) ||
                (!scene.volume && (!!project.live || !!scene.inkBoard))}
                aria-pressed={!!scene.volume} onClick={() => editScene(scene.volume ?
                  { volume: undefined, camera: undefined } : { volume: true, camera: "left" })}>
                {scene.volume ? "Use 2D stage" : "Use 3D stage"}
              </button>
              {scene.volume && <Select label="Stage camera" value={scene.camera ?? "classic"}
                items={scene.objects.some((item) => item.characterClip !== undefined) ? stageCameras : ["classic", ...stageCameras]}
                onChange={(camera) => editScene({ camera: camera === "classic" ? undefined : camera })} />}
            </section>
            {scene.camera && <SpatialTools key={scene.id} scene={scene} scenes={project.scenes} assets={project.assets} change={editScene} />}
            <section className="space-y-2 rounded-control border border-line p-3">
              <h3 className="font-bold">Player-drawn ramps</h3>
              <p className="text-sm text-tx2">Drawn lines catch falling physics pieces. The Draw event runs when the game accepts a stroke.</p>
              <button className={button} disabled={(!!project.live || !!scene.volume) && !scene.inkBoard} aria-pressed={!!scene.inkBoard}
                onClick={() => editScene({ inkBoard: scene.inkBoard ? undefined : { strokes: 2, length: 560, thickness: 10 } })}>
                {scene.inkBoard ? "Disable drawn ramps" : "Enable drawn ramps"}
              </button>
              {scene.inkBoard && (
                <div className="grid gap-2 sm:grid-cols-3">
                  <Select label="Ink physics" value={scene.inkBoard.moving ? "moving" : "ramps"}
                    items={[{ value: "ramps", label: "Fixed ramps" }, { value: "moving", label: "Moving freeform shapes" }]}
                    onChange={(mode) => editScene({ inkBoard: { ...scene.inkBoard!, moving: mode === "moving" ? { gravity: 3, bounce: 30, spin: 3 } : undefined } })} />
                  <NumberField label="Stroke allowance" min={1} max={4} value={scene.inkBoard.strokes}
                    onChange={(strokes) => editScene({ inkBoard: { ...scene.inkBoard!, strokes } })} />
                  <NumberField label="Ink length" min={40} max={1100} value={scene.inkBoard.length}
                    onChange={(length) => editScene({ inkBoard: { ...scene.inkBoard!, length } })} />
                  <NumberField label="Ink thickness" min={4} max={20} value={scene.inkBoard.thickness}
                    onChange={(thickness) => editScene({ inkBoard: { ...scene.inkBoard!, thickness } })} />
                  <NumberField label="Drawing area height" min={30} max={500} value={scene.inkBoard.ceiling ?? 500}
                    onChange={(ceiling) => editScene({ inkBoard: { ...scene.inkBoard!, ceiling } })} />
                  {scene.inkBoard.moving && <>
                    <NumberField label="Ink gravity" min={0} max={8} value={scene.inkBoard.moving.gravity}
                      onChange={(gravity) => editScene({ inkBoard: { ...scene.inkBoard!, moving: { ...scene.inkBoard!.moving!, gravity } } })} />
                    <NumberField label="Ink bounce" min={0} max={80} value={scene.inkBoard.moving.bounce}
                      onChange={(bounce) => editScene({ inkBoard: { ...scene.inkBoard!, moving: { ...scene.inkBoard!.moving!, bounce } } })} />
                    <NumberField label="Ink spin" min={-12} max={12} value={scene.inkBoard.moving.spin}
                      onChange={(spin) => editScene({ inkBoard: { ...scene.inkBoard!, moving: { ...scene.inkBoard!.moving!, spin } } })} />
                    <NumberField label="Ink drift" min={-12} max={12} value={scene.inkBoard.moving.drift ?? 0}
                      onChange={(drift) => editScene({ inkBoard: { ...scene.inkBoard!, moving: { ...scene.inkBoard!.moving!, drift } } })} />
                  </>}
                </div>
              )}
            </section>
            <h3 className="font-bold">Spring links</h3>
            <p className="text-sm text-tx2">Connect a physics object to an anchor. Adjust length, strength and damping, then playtest the response.</p>
            {(scene.springs ?? []).map((spring, index) => {
              const update = (patch: Partial<typeof spring>) => editScene({
                springs: (scene.springs ?? []).map((link, i) => i === index ? { ...link, ...patch } : link),
              });
              const names = scene.objects.map((item) => ({ value: item.id, label: item.name }));
              return (
                <div key={index} className="grid gap-2 rounded-control border border-line p-3 sm:grid-cols-2">
                  <Select label="Spring body" value={spring.body} items={names.filter((item) => item.value !== spring.anchor)} onChange={(body) => update({ body })} />
                  <Select label="Spring anchor" value={spring.anchor} items={names.filter((item) => item.value !== spring.body)} onChange={(anchor) => update({ anchor })} />
                  <NumberField label="Spring length" min={4} max={400} value={spring.length} onChange={(length) => update({ length })} />
                  <NumberField label="Spring strength" min={1} max={50} value={spring.strength} onChange={(strength) => update({ strength })} />
                  <NumberField label="Spring damping" min={0} max={90} value={spring.damping} onChange={(damping) => update({ damping })} />
                  <button className={button} onClick={() => editScene({ springs: scene.springs?.filter((_, i) => i !== index) })}>Remove spring</button>
                </div>
              );
            })}
            <button className={button} disabled={scene.objects.length < 2 ||
              (scene.springs?.length ?? 0) >= 12 || !scene.objects.some((obj) => obj.physics && !scene.springs?.some((spring) => spring.body === obj.id))}
                onClick={() => {
                  const body = scene.objects.find((obj) => obj.physics && !scene.springs?.some((spring) => spring.body === obj.id));
                  const anchor = scene.objects.find((obj) => obj.id !== body?.id);
                  if (!body || !anchor) return;
                  editScene({ springs: [...(scene.springs ?? []), { body: body.id, anchor: anchor.id, length: 80, strength: 12, damping: 20 }] });
                }}>Add spring</button>
          </div>
        )}
        {tab === "timeline" && (
          <div className="space-y-3">
            <div className="h-10 bg-s2 border border-line rounded-control relative overflow-hidden">
              {scene.timeline.map((k, i) => (
                <span
                  key={i}
                  title={`Tick ${k.tick}`}
                  className="absolute h-8 top-1 w-2 bg-mint rounded-control"
                  style={{ left: `${(100 * k.tick) / project.maxTicks}%` }}
                />
              ))}
            </div>
            <button
              className={button}
              disabled={
                scene.timeline.length >= 120 || (!scene.objects.length && !project.variables.length)
              }
              onClick={() =>
                editScene({
                  timeline: [
                    ...scene.timeline,
                    {
                      tick: 1,
                      target: scene.objects[0]
                        ? { kind: "property", id: scene.objects[0].id, property: "visible" }
                        : { kind: "variable", id: project.variables[0]!.id },
                      value: 1,
                    },
                  ],
                })
              }
            >
              + Keyframe
            </button>
            {scene.timeline.map((k, i) => (
              <div key={i} className="grid sm:grid-cols-[1fr_2fr_1fr_auto] gap-2 items-end">
                <NumberField
                  label="At tick"
                  value={k.tick}
                  min={1}
                  max={project.maxTicks}
                  onChange={(tick) =>
                    editScene({
                      timeline: scene.timeline.map((x, n) => (n === i ? { ...x, tick } : x)),
                    })
                  }
                />
                <RefPicker
                  label="Change"
                  value={k.target}
                  project={project}
                  scene={scene}
                  write
                  set={(target) =>
                    editScene({
                      timeline: scene.timeline.map((x, n) =>
                        n === i ? { ...x, target: target as EngineWritable } : x
                      ),
                    })
                  }
                />
                <NumberField
                  label="Set value"
                  value={k.value}
                  onChange={(value) =>
                    editScene({
                      timeline: scene.timeline.map((x, n) => (n === i ? { ...x, value } : x)),
                    })
                  }
                />
                <Select
                  label="Transition"
                  value={k.curve ?? "step"}
                  items={["step", "linear"]}
                  onChange={(curve) =>
                    editScene({
                      timeline: scene.timeline.map((x, n) => (n === i ? { ...x, curve } : x)),
                    })
                  }
                />
                <button
                  className={button}
                  onClick={() => editScene({ timeline: scene.timeline.filter((_, n) => n !== i) })}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        {tab === "versions" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 text-xs text-tx2">
                Publication day (IST)
                <input
                  aria-label="Publication day"
                  type="date"
                  className={field}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <button
                className={button}
                disabled={busy || !remote || dirty || remote.head.action !== "draft"}
                onClick={() => save("approve")}
              >
                Approve draft
              </button>
              <button
                className={button + " !border-mint"}
                disabled={busy || !remote || dirty || remote.head.action !== "approve"}
                onClick={() => save("publish")}
              >
                Publish edition
              </button>
            </div>
            <TextField label="Release reason" value={note} max={160} onChange={setNote} />
            <div className="flex flex-wrap gap-2 items-end">
              <Select
                label="Previous publication"
                value={source}
                items={[
                  { value: "", label: "Choose a version" },
                  ...(remote?.history ?? [])
                    .filter((h) => ["publish", "rollback"].includes(h.action))
                    .map((h) => ({
                      value: h.id,
                      label: `${h.action} · ${new Date(h.created_at).toLocaleString()}`,
                    })),
                ]}
                onChange={setSource}
              />
              <button
                className={button}
                disabled={busy || !source || note.trim().length < 2}
                onClick={() => save("rollback")}
              >
                Rollback future edition
              </button>
              <button
                className={button}
                disabled={busy || !remote || note.trim().length < 2}
                onClick={() => save("retire")}
              >
                Retire edition
              </button>
            </div>
            {remote?.publications.map((p) => (
              <p key={p.day} className="text-sm">
                {p.day} · {p.active ? "Published" : "Retired"} · {p.revision_id.slice(0, 8)}
              </p>
            ))}
            {remote?.history.map((h) => (
              <p className="text-xs text-tx2 break-all" key={h.id}>
                {new Date(h.created_at).toLocaleString()} · {h.action} · {h.note}
              </p>
            ))}
          </div>
        )}
      </section>
          )}
        </StudioSideDock>
      </div>
    </div>
  );
}
