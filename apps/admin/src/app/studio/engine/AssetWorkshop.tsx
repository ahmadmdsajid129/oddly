"use client";
import React, { useState } from "react";
import {
  WIDTH,
  HEIGHT,
  type EngineProject,
  type EngineObject,
  type EngineAsset,
} from "@oddly/shared/engine";
import { button, NumberField, Select, TextField, freshId } from "./LogicEditor";

export function AssetWorkshop({
  project,
  commit,
}: {
  project: EngineProject;
  commit: (p: EngineProject) => void;
}) {
  const [id, setId] = useState(""),
    [point, setPoint] = useState(0);
  const asset = project.assets.find((a) => a.id === id);
  function change(next: EngineAsset) {
    commit({ ...project, assets: project.assets.map((a) => (a.id === next.id ? next : a)) });
  }
  return (
    <details className="border border-line rounded-m p-3 space-y-2">
      <summary className="font-bold cursor-pointer">Asset workshop</summary>
      <Select
        label="Edit reusable artwork"
        value={id}
        items={[
          { value: "", label: "Choose an asset" },
          ...project.assets.map((a) => ({ value: a.id, label: a.name })),
        ]}
        onChange={(v) => {
          setId(v);
          setPoint(0);
        }}
      />
      {asset && (
        <>
          <TextField
            label="Asset name"
            value={asset.name}
            max={40}
            onChange={(name) => change({ ...asset, name })}
          />
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={project.assets.length >= 16}
              onClick={() => {
                const a = {
                  ...structuredClone(asset),
                  id: freshId("asset"),
                  name: (asset.name + " copy").slice(0, 40),
                };
                commit({ ...project, assets: [...project.assets, a] });
                setId(a.id);
              }}
            >
              Duplicate artwork
            </button>
            <button
              className={button}
              disabled={project.scenes.some((s) => s.backdrop === asset.id || s.objects.some((o) => o.asset === asset.id) ||
                s.rules.some((r) => r.actions.some((a) => a.kind === "sound" && a.sound === "asset:" + asset.id)))}
              onClick={() => {
                commit({ ...project, assets: project.assets.filter((a) => a.id !== id) });
                setId("");
              }}
            >
              Delete unused artwork
            </button>
          </div>
          {asset.kind === "image" ? (
            <img className="max-h-40 max-w-full object-contain" src={asset.data} alt={asset.name} />
          ) : asset.kind === "video" ? (
            <video className="max-h-40 max-w-full" src={asset.data} aria-label={asset.name} controls muted playsInline preload="metadata" />
          ) : asset.kind === "audio" ? (
            <audio className="w-full max-w-full" src={asset.data} aria-label={asset.name} controls preload="metadata" />
          ) : asset.kind === "character" ? (
            <p className="text-sm">{asset.vertices} vertices · {asset.clips.map((clip) => clip.name).join(", ")}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  onClick={() => change({ ...asset, smooth: !asset.smooth })}
                >
                  {asset.smooth ? "Straight corners" : "Smooth curves"}
                </button>
                <button
                  className={button}
                  onClick={() => change({ ...asset, closed: !asset.closed })}
                >
                  {asset.closed ? "Open path" : "Close path"}
                </button>
                <button
                  className={button}
                  onClick={() =>
                    change({ ...asset, points: asset.points.map(([x, y]) => [WIDTH - x, y]) })
                  }
                >
                  Mirror drawing
                </button>
                <button
                  className={button}
                  onClick={() =>
                    change({ ...asset, points: asset.points.map(([x, y]) => [x, HEIGHT - y]) })
                  }
                >
                  Flip drawing
                </button>
              </div>
              <Select
                label="Path point"
                value={String(Math.min(point, asset.points.length - 1))}
                items={asset.points.map((_, i) => ({
                  value: String(i),
                  label: "Point " + (i + 1),
                }))}
                onChange={(v) => setPoint(Number(v))}
              />
              {asset.points[point] && (
                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="Point X"
                    value={asset.points[point][0]}
                    min={0}
                    max={WIDTH}
                    onChange={(x) =>
                      change({
                        ...asset,
                        points: asset.points.map((p, i) => (i === point ? [x, p[1]] : p)),
                      })
                    }
                  />
                  <NumberField
                    label="Point Y"
                    value={asset.points[point][1]}
                    min={0}
                    max={HEIGHT}
                    onChange={(y) =>
                      change({
                        ...asset,
                        points: asset.points.map((p, i) => (i === point ? [p[0], y] : p)),
                      })
                    }
                  />
                  <button
                    className={button}
                    disabled={asset.points.length >= 256}
                    onClick={() => {
                      const points = [...asset.points];
                      points.splice(point + 1, 0, [...points[point]!]);
                      change({ ...asset, points });
                      setPoint(point + 1);
                    }}
                  >
                    Insert point
                  </button>
                  <button
                    className={button}
                    disabled={asset.points.length <= 2}
                    onClick={() => {
                      change({ ...asset, points: asset.points.filter((_, i) => i !== point) });
                      setPoint(Math.max(0, point - 1));
                    }}
                  >
                    Erase point
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
export function ArtworkProperties({
  object: o,
  change,
}: {
  object: EngineObject;
  change: (patch: Partial<EngineObject>) => void;
}) {
  const crop = o.crop ?? { left: 0, top: 0, right: 100, bottom: 100 };
  return (
    <details className="border border-line rounded-m p-2 space-y-2">
      <summary className="font-bold cursor-pointer">Artwork & masks</summary>
      <div className="flex flex-wrap gap-1">
        <button
          className={button}
          aria-pressed={!!o.flipX}
          onClick={() => change({ flipX: !o.flipX })}
        >
          Flip X
        </button>
        <button
          className={button}
          aria-pressed={!!o.flipY}
          onClick={() => change({ flipY: !o.flipY })}
        >
          Flip Y
        </button>
      </div>
      <Select
        label="Clipping mask"
        value={o.mask ?? ""}
        items={[
          { value: "", label: "None" },
          { value: "rectangle", label: "Rectangle" },
          { value: "ellipse", label: "Ellipse" },
          { value: "triangle", label: "Triangle" },
        ]}
        onChange={(mask) => change({ mask: mask || undefined })}
      />
      {o.shape === "image" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(["left", "top", "right", "bottom"] as const).map((k) => (
              <NumberField
                key={k}
                label={"Crop " + k + " %"}
                value={crop[k]}
                min={k === "left" || k === "top" ? 0 : 1}
                max={k === "left" ? crop.right - 1 : k === "top" ? crop.bottom - 1 : 100}
                onChange={(v) =>
                  change({
                    crop: {
                      ...crop,
                      [k]:
                        k === "right"
                          ? Math.max(crop.left + 1, v)
                          : k === "bottom"
                            ? Math.max(crop.top + 1, v)
                            : v,
                    },
                  })
                }
              />
            ))}
          </div>
          <button className={button} onClick={() => change({ crop: undefined })}>
            Reset crop
          </button>
        </>
      )}
    </details>
  );
}
