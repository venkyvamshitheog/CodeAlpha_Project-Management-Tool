import { cn } from "@/lib/utils";

type Props = { name: string; avatarUrl?: string | null; className?: string };

export function UserAvatar({ name, avatarUrl, className }: Props) {
  const initials = name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const base = cn(
    "inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-[11px] font-semibold text-primary-foreground ring-2 ring-card",
    className,
  );
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} title={name} className={base} referrerPolicy="no-referrer" />;
  }
  return (
    <span className={base} title={name} aria-label={name}>
      {initials || "?"}
    </span>
  );
}
