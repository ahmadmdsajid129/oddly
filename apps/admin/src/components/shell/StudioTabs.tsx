import Link from "next/link";
import { CalendarClock, Layers, Workflow } from "lucide-react";

const tabs = [
  { href: "/studio", label: "Playground Studio", icon: Layers },
  { href: "/studio/engine", label: "Game Engine", icon: Workflow },
  { href: "/studio/daily", label: "Daily Level Workshop", icon: CalendarClock },
] as const;

export function StudioTabs({ active }: { active: (typeof tabs)[number]["href"] }) {
  return (
    <nav aria-label="Studio workspaces" className="grid w-full grid-cols-3 gap-2 pb-1 sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active === href ? "page" : undefined}
          className="admin-action flex min-w-0 flex-col items-center justify-center gap-1.5 px-1 py-2 text-center text-[11px] leading-tight font-bold hover:bg-s3 sm:flex-row sm:gap-2 sm:px-3 sm:text-xs"
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
