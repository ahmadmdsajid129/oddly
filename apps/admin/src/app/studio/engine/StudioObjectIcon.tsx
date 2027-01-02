import {
  Box, Circle, Cylinder, Diamond, Globe2, Image, Lightbulb, MousePointerClick, PersonStanding,
  RectangleHorizontal, Slash, Spline, Star, Triangle, TriangleRight, Type, type LucideIcon,
} from "lucide-react";
import type { EngineAsset, EngineObject } from "@oddly/shared/engine";

const shapes: Record<EngineObject["shape"], LucideIcon> = {
  rectangle: RectangleHorizontal,
  ellipse: Circle,
  triangle: Triangle,
  line: Slash,
  text: Type,
  button: MousePointerClick,
  star: Star,
  path: Spline,
  image: Image,
};
const meshes: Record<NonNullable<EngineObject["mesh"]>, LucideIcon> = {
  box: Box,
  gem: Diamond,
  column: Cylinder,
  ramp: TriangleRight,
  sphere: Globe2,
  character: PersonStanding,
  lantern: Lightbulb,
};

export function studioObjectType(object: EngineObject, assets: readonly EngineAsset[]) {
  if (object.asset && assets.some(({ id, kind }) => id === object.asset && kind === "character")) return "character";
  return object.mesh ?? object.shape;
}

export function StudioObjectIcon({ shape, mesh, importedCharacter = false, size = 16 }: {
  shape: EngineObject["shape"];
  mesh?: EngineObject["mesh"];
  importedCharacter?: boolean;
  size?: number;
}) {
  const Icon = importedCharacter ? PersonStanding : mesh ? meshes[mesh] : shapes[shape];
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true" data-object-icon={importedCharacter ? "character" : mesh ?? shape} />;
}
