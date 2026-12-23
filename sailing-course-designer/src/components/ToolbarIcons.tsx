import type { ReactNode } from 'react'

/** Toolbar icons: drawn in em so they scale with the interface. */
const iconProps = {
  width: "1.75em",
  height: "1.75em",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Small corner badge on a toolbar icon: + / - / tick or a number. */
function Badge({ children }: { children: ReactNode }) {
  return (
    <g>
      <circle cx="19.5" cy="4.5" r="4.3" fill="currentColor" stroke="none" />
      <g stroke="var(--badge-ink, white)" fill="var(--badge-ink, white)">
        {children}
      </g>
    </g>
  );
}

/** Checkered race flag (left) and the committee boat (right); plus / minus badge. */
export function StartLineIcon({ remove }: { remove: boolean }) {
  const checks = [
    [0, 0],
    [6, 0],
    [3, 2],
    [0, 4],
    [6, 4],
  ];
  return (
    <svg {...iconProps}>
      {/* Flag pole and checkered flag */}
      <path d="M3.5 21 V3.5" />
      <g transform="translate(3.5 3.5)">
        <rect width="9" height="6" fill="var(--badge-ink, white)" />
        {checks.map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="3"
            height="2"
            fill="currentColor"
            stroke="none"
          />
        ))}
        <rect width="9" height="6" />
      </g>
      {/* Committee boat */}
      <path d="M11 18 H22.5 L20.8 21 H12.7 Z" />
      <path d="M14 18 V15.8 H18.5 V18" />
      <Badge>
        {remove ? (
          <path d="M17.1 4.5 H21.9" strokeWidth={1.6} />
        ) : (
          <path d="M19.5 2.1 V6.9 M17.1 4.5 H21.9" strokeWidth={1.6} />
        )}
      </Badge>
    </svg>
  );
}

/** An inflatable tetrahedron racing mark on the water with a plus (a tick while placing marks). */
export function BuoyIcon({ done }: { done: boolean }) {
  return (
    <svg {...iconProps}>
      <path d="M3 20.5 C5 19.3 7 19.3 9 20.5 S13 21.7 15 20.5 S19 19.3 21 20.5" />
      {/* Inflatable tetrahedron mark: two faces, the right one shaded */}
      <path d="M11 5 L4.5 18.5 Q10 20.2 17.5 18.5 Z" />
      <path d="M11 5 L12.2 19.4" />
      <path d="M11 5 L17.5 18.5 Q14.8 19.2 12.2 19.4 Z" fill="currentColor" fillOpacity={0.35} />
      <Badge>
        {done ? (
          <path d="M17.5 4.5 L19 6.1 L21.7 3.1" strokeWidth={1.6} fill="none" />
        ) : (
          <path d="M19.5 2.1 V6.9 M17.1 4.5 H21.9" strokeWidth={1.6} />
        )}
      </Badge>
    </svg>
  );
}

/** Settings sliders (course order and settings), with the number of marks. */
export function ToolkitIcon({ count }: { count: number }) {
  return (
    <svg {...iconProps}>
      {/* Kept clear of the count badge in the top right corner */}
      <g transform="translate(-0.5 2) scale(0.85)">
        <path d="M3 6 H19 M3 12 H19 M3 18 H19" />
        <circle cx="7" cy="6" r="2.2" fill="var(--badge-ink, white)" />
        <circle cx="14" cy="12" r="2.2" fill="var(--badge-ink, white)" />
        <circle cx="9" cy="18" r="2.2" fill="var(--badge-ink, white)" />
      </g>
      {count > 0 && (
        <Badge>
          <text
            x="19.5"
            y="4.5"
            dy="0.35em"
            textAnchor="middle"
            fontSize="6"
            fontWeight="700"
            stroke="none"
          >
            {count > 9 ? "9+" : count}
          </text>
        </Badge>
      )}
    </svg>
  );
}

/**
 * A toolbar button named in help text: its icon on phones (where the toolbar shows icons),
 * its label on wider screens (where it shows words).
 */
export function ButtonHint({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <>
      <span
        className="mx-0.5 inline-flex items-center rounded border border-neutral-300 bg-white px-1 align-middle text-neutral-800 md:hidden"
        aria-label={label}
      >
        {icon}
      </span>
      <b className="hidden md:inline">{label}</b>
    </>
  )
}
