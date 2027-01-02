"use client";

import { useRef, useState, type ChangeEvent, type Ref } from "react";
import { assetBytes, type EngineAsset, type EngineProject, type EngineScene } from "@oddly/shared/engine";
import { freshId, NumberField, Select } from "./LogicEditor";

const formats = new Set(["image/png", "image/jpeg", "video/webm", "video/mp4", "audio/mpeg", "audio/ogg", "audio/wav"]);

export function SceneMedia({ project, scene, change, onMessage, mediaInputs }: {
  project: EngineProject;
  scene: EngineScene;
  change: (patch: Partial<EngineScene>, assets?: EngineAsset[]) => void;
  onMessage: (message: string) => void;
  mediaInputs: Record<"image" | "audio" | "video", Ref<HTMLInputElement>>;
}) {
  const [uploading, setUploading] = useState(false);
  const latest = useRef({ project, change });
  latest.current = { project, change };
  async function upload(file: File) {
    const kind = file.type.split("/")[0] as "image" | "audio" | "video";
    if (!formats.has(file.type) || file.size > (kind === "video" ? 190_000 : 110_000) || !file.size) {
      onMessage("Choose a supported image or audio file up to 110 KB, or a video up to 190 KB.");
      return;
    }
    setUploading(true);
    try {
      if (kind === "image") {
        const image = await createImageBitmap(file);
        const valid = image.width <= 1024 && image.height <= 1024;
        image.close();
        if (!valid) throw Error("Images must fit inside 1024 × 1024.");
      }
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(Error("Cannot read media."));
        reader.onerror = () => reject(Error("Cannot read media."));
        reader.readAsDataURL(file);
      });
      const assets = latest.current.project.assets;
      if (assets.length >= 16 || data.length + assets.reduce((sum, asset) => sum + assetBytes(asset), 0) > 450_000)
        throw Error("The media library is full. Remove an unused asset first.");
      const asset = { id: freshId("media"), name: file.name.slice(0, 40), kind, data };
      latest.current.change({}, [...assets, asset]);
      onMessage(`Added ${asset.name} to the asset workshop.`);
    } catch (error) {
      onMessage((error as Error).message);
    } finally {
      setUploading(false);
    }
  }
  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) void upload(file);
    event.target.value = "";
  }
  return (
    <details className="space-y-2 rounded-control border border-line p-3">
      <summary className="min-h-11 cursor-pointer font-bold">Backdrops, lighting and audio</summary>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Scene backdrop" value={scene.backdrop ?? ""} onChange={(value) => change({ backdrop: value || undefined })}
          items={[{ value: "", label: "Canvas paper and artwork" }, ...project.assets
            .filter(({ kind }) => kind === "path" || kind === "image" || kind === "video").map(({ id, name }) => ({ value: id, label: name }))]} />
        <NumberField label="Ambient light (%)" value={scene.ambient ?? 100} min={0} max={100}
          onChange={(ambient) => change({ ambient })} />
      </div>
      <label className="grid gap-2 text-sm font-semibold">
        Upload media
        <input type="file" className="min-h-11 w-full min-w-0 text-sm" accept={[...formats].join(",")} disabled={uploading}
          onChange={choose} />
      </label>
      {(["image", "audio", "video"] as const).map((kind) => <input key={kind} type="file" hidden ref={mediaInputs[kind]}
        aria-label={`Import ${kind} file`}
        accept={[...formats].filter((format) => format.startsWith(kind + "/")).join(",")}
        disabled={uploading} onChange={choose} />)}
      <p className="text-sm text-tx2">Choose a drawing, image or muted video for the stage. Assign audio to Play sound in Logic. Set ambient light below 100% to see lamps.</p>
    </details>
  );
}
