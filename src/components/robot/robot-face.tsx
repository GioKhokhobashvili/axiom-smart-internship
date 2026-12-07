import { cn } from "@/lib/utils";

export type RobotState = "idle" | "listening" | "thinking" | "speaking" | "error";

export function RobotFace({
  state = "idle",
  compact = false,
}: {
  state?: RobotState;
  compact?: boolean;
}) {
  const isActive = state !== "idle";
  return (
    <div
      className={cn(
        "relative mx-auto aspect-square w-full max-w-[440px]",
        compact && "max-w-[310px]",
      )}
      data-robot-state={state}
    >
      <div
        className={cn(
          "absolute inset-[8%] rounded-full border border-primary/15 transition-all duration-700",
          isActive && "scale-105 border-primary/35",
        )}
      />
      <div className="absolute inset-[17%] rounded-full border border-dashed border-primary/20 [animation:spin_28s_linear_infinite]" />
      <div className="absolute inset-[27%] rounded-full bg-primary/5 blur-2xl" />
      <svg
        viewBox="0 0 420 420"
        className="robot-float relative size-full overflow-visible text-primary"
        role="img"
        aria-label={`Axiom virtual robot — ${state}`}
      >
        <defs>
          <linearGradient id="shell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="[stop-color:var(--panel-raised)]" />
            <stop offset="1" className="[stop-color:var(--secondary)]" />
          </linearGradient>
          <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="[stop-color:var(--background)]" />
            <stop offset="1" className="[stop-color:var(--panel)]" />
          </linearGradient>
        </defs>
        <path
          d="M210 73V46"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".65"
        />
        <circle
          cx="210"
          cy="39"
          r="7"
          fill="currentColor"
          className={isActive ? "status-pulse" : ""}
        />
        <path
          d="M132 135 107 112M288 135l25-23"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".35"
        />
        <circle cx="103" cy="108" r="6" fill="currentColor" opacity=".45" />
        <circle cx="317" cy="108" r="6" fill="currentColor" opacity=".45" />
        <rect
          x="91"
          y="83"
          width="238"
          height="238"
          rx="86"
          fill="url(#shell)"
          stroke="currentColor"
          strokeOpacity=".24"
          strokeWidth="2"
        />
        <rect
          x="110"
          y="105"
          width="200"
          height="185"
          rx="67"
          fill="url(#face)"
          stroke="currentColor"
          strokeOpacity=".18"
        />
        <path
          d="M128 142c38-31 126-31 164 0"
          stroke="currentColor"
          strokeOpacity=".08"
          strokeWidth="2"
          fill="none"
        />
        <g className="transition-all duration-300">
          {state === "error" ? (
            <>
              <path
                d="m145 172 24 24m0-24-24 24M251 172l24 24m0-24-24 24"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
              />
            </>
          ) : state === "thinking" ? (
            <>
              <rect x="140" y="174" width="38" height="13" rx="6.5" fill="currentColor" />
              <rect
                x="242"
                y="174"
                width="38"
                height="13"
                rx="6.5"
                fill="currentColor"
                opacity=".45"
              />
            </>
          ) : (
            <>
              <rect
                x="139"
                y="164"
                width="42"
                height={state === "listening" ? 42 : 34}
                rx="17"
                fill="currentColor"
              />
              <rect
                x="239"
                y="164"
                width="42"
                height={state === "listening" ? 42 : 34}
                rx="17"
                fill="currentColor"
              />
              <circle cx="155" cy="174" r="5" className="fill-primary-foreground" opacity=".8" />
              <circle cx="255" cy="174" r="5" className="fill-primary-foreground" opacity=".8" />
            </>
          )}
        </g>
        {state === "speaking" ? (
          <g fill="currentColor">
            {[0, 1, 2, 3, 4].map((bar) => (
              <rect
                key={bar}
                x={177 + bar * 17}
                y="232"
                width="7"
                height={bar % 2 === 0 ? 26 : 38}
                rx="3.5"
                className="sound-bar"
                style={{ animationDelay: `${bar * 90}ms` }}
              />
            ))}
          </g>
        ) : state === "thinking" ? (
          <g fill="currentColor">
            <circle cx="190" cy="240" r="5" className="status-pulse" />
            <circle
              cx="210"
              cy="240"
              r="5"
              className="status-pulse"
              style={{ animationDelay: "180ms" }}
            />
            <circle
              cx="230"
              cy="240"
              r="5"
              className="status-pulse"
              style={{ animationDelay: "360ms" }}
            />
          </g>
        ) : (
          <path
            d={
              state === "error"
                ? "M185 248h50"
                : state === "listening"
                  ? "M177 237q33 29 66 0"
                  : "M185 240q25 18 50 0"
            }
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <path
          d="M166 322v20h88v-20"
          fill="none"
          stroke="currentColor"
          strokeOpacity=".25"
          strokeWidth="3"
        />
        <path
          d="M142 354h136"
          stroke="currentColor"
          strokeOpacity=".25"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M120 118v-12a18 18 0 0 1 18-18h22"
          stroke="currentColor"
          strokeOpacity=".4"
          strokeWidth="2"
          fill="none"
        />
        <path
          d="M300 284v12a18 18 0 0 1-18 18h-22"
          stroke="currentColor"
          strokeOpacity=".4"
          strokeWidth="2"
          fill="none"
        />
      </svg>
      <div className="pointer-events-none absolute inset-x-[16%] top-[18%] h-px bg-primary/40 blur-[0.5px] scan-line" />
      <div className="absolute bottom-[5%] left-1/2 h-5 w-1/2 -translate-x-1/2 rounded-full bg-primary/15 blur-xl" />
    </div>
  );
}
