"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AlertTriangle, Building2, CalendarDays, ClipboardList, Download, Home, ShieldCheck, UserRound } from "lucide-react";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import type { Role } from "@/types/auth";

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
};

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  roles: Role[];
};

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: Home,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR", "GENERAL"]
  },
  {
    href: "/track-sheet",
    label: "Track Sheet",
    icon: ClipboardList,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR", "GENERAL"]
  },
  {
    href: "/students",
    label: "Students",
    icon: UserRound,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]
  },
  {
    href: "/students/unresolved",
    label: "Unresolved IDs",
    icon: AlertTriangle,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]
  },
  {
    href: "/companies",
    label: "Companies",
    icon: Building2,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]
  },
  {
    href: "/exports",
    label: "Exports",
    icon: Download,
    roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]
  },
  {
    href: "/settings/activity-log",
    label: "Activity Log",
    icon: ShieldCheck,
    roles: ["CONVENER", "DEPUTY_CONVENER"]
  },
  {
    href: "/settings/accounts",
    label: "SPC Accounts",
    icon: ShieldCheck,
    roles: ["CONVENER"]
  }
];

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { user, isLoading } = useCurrentUser();
  const { season } = useActiveSeason();

  const role = user?.role ?? "GENERAL";
  const allowedItems = useMemo(() => NAV_ITEMS.filter((item) => item.roles.includes(role)), [role]);

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 border-r border-brand/20 bg-white/95 p-4 shadow-panel transition-transform duration-300 lg:static lg:translate-x-0 ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">PMP SPC Tool</p>
            <h1 className="text-lg font-bold text-brand">Operations Shell</h1>
          </div>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex items-center gap-2 text-sm text-brand">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            <span>{season.label}</span>
          </div>
          <StatusBadge status={season.isPublished ? "success" : "warning"} label={season.isPublished ? "Published" : "Draft"} />
        </div>

        <nav aria-label="Primary navigation" className="space-y-1">
          {allowedItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-brand/10 hover:text-brand"
                onClick={onClose}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
          <div className="mb-1 flex items-center gap-2 text-brand">
            <UserRound className="h-4 w-4" aria-hidden="true" />
            <span className="font-medium">Current User</span>
          </div>
          {isLoading ? (
            <p>Loading user...</p>
          ) : (
            <>
              <p className="truncate">{user?.email ?? "demo.user@spc.edu"}</p>
              <p className="mt-1 font-mono text-xs uppercase tracking-wide">{role.replaceAll("_", " ")}</p>
            </>
          )}
        </div>
      </aside>

      {isOpen ? <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={onClose} /> : null}
    </>
  );
}
