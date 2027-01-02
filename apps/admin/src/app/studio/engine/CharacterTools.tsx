"use client";

import { useRef, useState, type Ref } from "react";
import { assetBytes, type EngineAsset } from "@oddly/shared/engine";
import { button, freshId } from "./LogicEditor";

type Character = Extract<EngineAsset, { kind: "character" }>;

export function CharacterTools({ assets, place, onMessage, upload }: {
  assets: EngineAsset[];
  place: (asset: Character, create: boolean) => void;
  onMessage: (message: string) => void;
  upload: Ref<HTMLInputElement>;
}) {
  const [busy, setBusy] = useState(false);
  const latest = useRef({ assets, place });
  latest.current = { assets, place };
  return (
    <details className="space-y-2 rounded-control border border-line p-3">
      <summary className="min-h-11 cursor-pointer font-bold">Animated characters</summary>
      <label className="grid gap-2 text-sm font-semibold">
        Import animated GLB
        <input ref={upload} type="file" className="min-h-11 w-full min-w-0 text-sm" accept=".glb,model/gltf-binary"
          disabled={busy} onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            setBusy(true);
            try {
              const { importCharacter } = await import("./ImportCharacter");
              const asset = await importCharacter(file, freshId("model"));
              const available = latest.current.assets;
              if (available.length >= 16 || available.reduce((sum, item) => sum + assetBytes(item), assetBytes(asset)) > 450_000)
                throw Error("This character exceeds the remaining project asset budget.");
              latest.current.place(asset, true);
              onMessage(`Imported ${asset.name} with ${asset.clips.length} animation clip${asset.clips.length === 1 ? "" : "s"}.`);
            } catch (error) { onMessage((error as Error).message); }
            finally { setBusy(false); }
          }} />
      </label>
      <p className="text-sm text-tx2">Use a low-poly, self-contained GLB. Studio uses its geometry and clips with your chosen tint.</p>
      <div className="flex flex-wrap gap-2">
        {assets.map((asset) => asset.kind === "character" && <button key={asset.id} className={button}
          onClick={() => place(asset, false)}>Place {asset.name}</button>)}
      </div>
    </details>
  );
}
