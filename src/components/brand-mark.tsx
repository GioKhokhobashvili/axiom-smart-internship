import { cn } from "@/lib/utils";

export function BrandMark({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <span className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary shadow-sm">
        <svg viewBox="0 0 32 32" className="size-6" fill="none" aria-hidden="true">
          <path d="M16 9V5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="4.5" r="1.8" fill="currentColor" />
          <rect x="6" y="9" width="20" height="16" rx="5" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M3 15.5v4M29 15.5v4M13 21h6"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="15.5" r="1.9" fill="currentColor" />
          <circle cx="20" cy="15.5" r="1.9" fill="currentColor" />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-primary status-pulse" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[15px] font-semibold tracking-[-0.025em] text-foreground">
            Axiom
          </span>
          <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.24em] text-muted-foreground">
            AI Studio
          </span>
        </span>
      )}
    </div>
  );
}
