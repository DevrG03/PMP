import { AlertTriangle, CheckCircle2, Clock3, CircleDashed, ShieldAlert, Trophy } from "lucide-react";

export type BadgeStatus = "idle" | "processing" | "success" | "warning" | "danger" | "placed";

type StatusBadgeProps = {
  status: BadgeStatus;
  label?: string;
  className?: string;
};

const STATUS_MAP: Record<BadgeStatus, { text: string; icon: typeof Clock3; classes: string }> = {
  idle: {
    text: "Idle",
    icon: CircleDashed,
    classes: "bg-slate-100 text-slate-700 ring-slate-300"
  },
  processing: {
    text: "Processing",
    icon: Clock3,
    classes: "bg-brand/10 text-brand ring-brand/25"
  },
  success: {
    text: "Success",
    icon: CheckCircle2,
    classes: "bg-success/10 text-success ring-success/30"
  },
  warning: {
    text: "Warning",
    icon: AlertTriangle,
    classes: "bg-warning/10 text-warning ring-warning/30"
  },
  danger: {
    text: "Error",
    icon: ShieldAlert,
    classes: "bg-danger/10 text-danger ring-danger/30"
  },
  placed: {
    text: "Placed",
    icon: Trophy,
    classes: "bg-placed/10 text-placed ring-placed/30"
  }
};

export function StatusBadge({ status, label, className = "" }: StatusBadgeProps) {
  const config = STATUS_MAP[status];
  const Icon = config.icon;
  const text = label ?? config.text;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${config.classes} ${className}`}
      role="status"
      aria-label={`Status: ${text}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
