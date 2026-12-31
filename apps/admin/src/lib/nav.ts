import type { AdminRole } from "./auth";

export interface NavRouteItem {
  href: string;
  label: string;
  group: "top" | "Operate" | "Content" | "People" | "Matching" | "System";
  shortcut?: string;
  roles: readonly AdminRole[];
}

const ALL_ROLES: readonly AdminRole[] = [
  "owner",
  "admin",
  "editor",
  "moderator",
  "analyst",
  "approver",
  "question_writer",
  "support",
  "developer",
];

export const ADMIN_NAV_ITEMS: NavRouteItem[] = [
  { href: "/", label: "Today", group: "top", shortcut: "g t", roles: ALL_ROLES },

  { href: "/drops", label: "Drop Calendar & Runway", group: "Operate", shortcut: "g d", roles: ALL_ROLES },
  { href: "/runbook", label: "Daily Runbook", group: "Operate", roles: ALL_ROLES },
  { href:"/studio/engine",label:"Game Engine",group:"Content",roles:["owner","admin"] },
  { href:"/studio",label:"Playground Studio",group:"Content",roles:["owner","admin"] },
  { href:"/studio/daily",label:"Daily Level Workshop",group:"Content",roles:["owner","admin"] },
  { href:"/content-radar",label:"Content Radar",group:"Content",roles:["owner","admin"] },
  { href:"/coincidence",label:"Final Coincidence Questions",group:"Content",roles:["owner","admin"] },
  { href: "/qa", label: "Test Playground", group: "Operate", roles: ["owner","admin"] },
  { href: "/incidents", label: "Incidents & Degradation", group: "Operate", roles: ["owner", "admin", "developer"] },

  { href: "/questions", label: "Question Library & Editor", group: "Content", shortcut: "g q", roles: ["owner", "admin", "editor", "question_writer", "approver", "analyst"] },
  { href: "/import", label: "Bulk Importer", group: "Content", roles: ["owner", "admin", "editor", "question_writer"] },
  { href: "/lanes", label: "Lanes & Taxonomy", group: "Content", roles: ["owner", "admin", "editor", "analyst"] },
  { href: "/bonus", label: "Bonus Pool & Badges", group: "Content", roles: ["owner", "admin", "editor", "analyst"] },

  { href: "/users", label: "Users", group: "People", shortcut: "g u", roles: ["owner", "admin", "moderator", "support"] },
  { href: "/reports", label: "Reports & DPDP", group: "People", shortcut: "g r", roles: ["owner", "admin", "moderator", "support"] },
  { href: "/moderation", label: "Text Safety Queue", group: "People", roles: ["owner", "admin", "moderator"] },

  { href: "/matching", label: "Matching Ops", group: "Matching", shortcut: "g m", roles: ["owner", "admin", "analyst", "developer"] },
  { href: "/super-twin", label: "Super Twin & Push", group: "Matching", roles: ["owner", "admin", "editor", "analyst"] },

  { href: "/config", label: "Config, Flags & Copy", group: "System", roles: ["owner", "admin", "editor"] },
  { href: "/roadmap", label: "Roadmap Flags", group: "System", roles: ["owner", "admin", "analyst"] },
  { href: "/audit", label: "Audit Log", group: "System", shortcut: "g a", roles: ["owner", "admin", "analyst"] },
  { href: "/team", label: "Admins & Roles", group: "System", roles: ["owner"] },
  { href: "/health", label: "System Health & Jobs", group: "System", shortcut: "g h", roles: ALL_ROLES },
];

export const LEGACY_REDIRECTS: Record<string, string> = {
  "/schedule": "/drops",
  "/safety": "/reports",
  "/resilience": "/incidents",
  "/ops": "/matching",
  "/bonus-badges": "/bonus",
  "/p2-surfaces": "/roadmap",
  "/text-safety": "/moderation",
};

export function canViewNavRoute(role: AdminRole | undefined, item: NavRouteItem): boolean {
  if (!role) return false;
  return item.roles.includes(role);
}

