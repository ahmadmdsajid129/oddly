import Link from "next/link";
import React, { type ComponentProps } from "react";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "../icons";
import { OmeTwinWordmark } from "../icons/OmeTwinWordmark";
import { DeskSketch, deskAction } from "./DeskSketch";

export function InfoHeader({
  title,
  kind = "help",
}: {
  title: string;
  kind?: ComponentProps<typeof DeskSketch>["kind"];
}) {
  return (
    <header className="space-y-4 mb-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/"
          aria-label="OmeTwin home"
          data-brand-home
          className="flex items-center gap-1.5 min-h-11 min-w-0"
        >
          <BrandMark size={32} />
          <OmeTwinWordmark className="w-24 text-ink" />
        </Link>
        <Link href="/me" className={deskAction}>
          <ArrowLeft size={17} /> Me
        </Link>
      </div>
      <div className="flex items-center gap-3">
        <DeskSketch kind={kind} className="size-12 -rotate-6" />
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold break-words">{title}</h1>
      </div>
    </header>
  );
}
