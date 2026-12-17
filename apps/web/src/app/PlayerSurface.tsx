"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
export function PlayerSurface({ children, preview }: { children: ReactNode; preview: ReactNode }) {
  return usePathname() === "/playground-preview" ? preview : children;
}
