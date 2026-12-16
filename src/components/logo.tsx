import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-lg font-bold", className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <rect x="7" y="8" width="5" height="16" rx="2" className="fill-accent" />
        <rect x="13.5" y="8" width="5" height="11" rx="2" className="fill-primary-foreground" />
        <rect x="20" y="8" width="5" height="7" rx="2" className="fill-primary-foreground/70" />
      </svg>
      Taskboard
    </span>
  );
}
