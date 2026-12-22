import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CourseCanvas } from "./components/CourseCanvas";
import { WORLD_MIN } from "./constants";
import { MarkPanel } from "./components/MarkPanel";
import { RoundingToggle } from "./components/RoundingToggle";
import { WindControl } from "./components/WindControl";
import { Legend } from "./components/Legend";
import { GuideToggles } from "./components/GuideToggles";
import { DebugMenu } from "./components/DebugMenu";
import { displayNames, GYBE_NEAR, gybeMargin, roundingAngles } from "./roles";
import { lapPin, PIN_ID, pinSelectable, startCrossing } from "./geometry";
import type { Mark } from "./model";
import { useCourse } from "./store";

export default function App() {
  const [addMode, setAddMode] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const course = useCourse((s) => s.course);
  const canUndo = useCourse((s) => s.past.length > 0);
  const canRedo = useCourse((s) => s.future.length > 0);
  const selectedId = useCourse((s) => s.selectedId);
  const lapping = !!lapPin(course);
  const pin = pinSelectable(course) ? course.startLine!.pin : null;
  // The pin end acts as a mark when the course laps round it; otherwise selecting it sets
  // which side it is kept on when starting.
  const selected: Mark | null =
    selectedId === PIN_ID && pin
      ? {
          id: PIN_ID,
          name: "Pin end",
          rounding: (lapping ? course.pinRounding : course.startSide) ?? "auto",
          x: pin.x,
          y: pin.y,
        }
      : (course.marks.find((m) => m.id === selectedId) ?? null);
  const angles = selected ? roundingAngles(course)[selected.id] : undefined;
  // Which side the pin ends up on at the start (Auto crosses towards the first mark).
  const start = startCrossing(course);
  const pinToPort =
    start && course.startLine
      ? start.dir.y * (course.startLine.pin.x - start.at.x) -
          start.dir.x * (course.startLine.pin.y - start.at.y) >
        0
      : true;
  const gybeStatus = !angles
    ? selected?.id === PIN_ID && !lapping
      ? `Start: pin to ${pinToPort ? "port" : "starboard"}`
      : null
    : angles.gybe
      ? "Gybe"
      : (gybeMargin(angles) ?? Infinity) <= GYBE_NEAR
        ? `${Math.round((gybeMargin(angles)! * 180) / Math.PI)}° to gybe`
        : "No gybe";
  const {
    undo,
    redo,
    placeStartLine,
    removeStartLine,
    deleteMark,
    setGate,
    select,
    clearCourse,
  } = useCourse.getState();

  // Keyboard shortcuts for desktop use.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        useCourse.getState().selectedId
      ) {
        deleteMark(useCourse.getState().selectedId!);
      } else if (e.key === "Escape") {
        setAddMode(false);
        select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, deleteMark, select]);

  const toggleStart = () => {
    if (course.startLine) removeStartLine();
    else placeStartLine({ x: 0, y: WORLD_MIN / 2 - 70 });
  };

  const empty = !course.startLine && course.marks.length === 0;

  return (
    <div className="flex h-dvh flex-col bg-white text-neutral-900">
      <header className="flex items-center justify-between border-b border-neutral-200 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <h1 className="text-sm font-semibold tracking-tight">
          Sailing Course Designer
        </h1>
        <div className="flex gap-1">
          {/* Clear is undoable, so no confirmation: Undo brings the course back. */}
          <IconButton
            label="Clear course"
            disabled={empty}
            onClick={() => {
              clearCourse();
              setAddMode(false);
            }}
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </IconButton>
          <IconButton label="Undo" disabled={!canUndo} onClick={undo}>
            <path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" />
          </IconButton>
          <IconButton label="Redo" disabled={!canRedo} onClick={redo}>
            <path d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" />
          </IconButton>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1">
          <CourseCanvas addMode={addMode} />

          <div className="pointer-events-none absolute top-3 left-3">
            <Legend />
          </div>

          <div className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
            <GuideToggles />
          </div>

          {/* Build number, to tell which version is running; tap it for the debug menu */}
          <DebugMenu />

          <div className="pointer-events-none absolute top-3 right-3">
            <WindControl />
          </div>

          {empty && (
            <div className="pointer-events-none absolute top-4 right-24 left-4 rounded-lg border border-neutral-200 bg-white/95 p-3 text-center text-sm text-neutral-600">
              Tap <b>Start line</b> to place the start, then double-tap the
              water (or use <b>+ Mark</b>) to drop marks.
            </div>
          )}
          {addMode && !empty && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
              <span className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
                Tap to place a mark
              </span>
            </div>
          )}

          {selected && (
            <div className="absolute inset-x-3 bottom-2 flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white p-1 shadow-sm md:inset-x-auto md:left-3 md:w-96">
              <span className="min-w-0 flex-1 px-1.5 leading-tight">
                <span className="block truncate text-sm font-medium">
                  {selected.id === PIN_ID
                    ? "Pin end"
                    : `${/^\d+$/.test(displayNames(course)[selected.id]) ? "Mark " : ""}${displayNames(course)[selected.id]}`}
                </span>
                {gybeStatus && (
                  <span
                    className={`block truncate text-[11px] ${angles?.gybe ? "font-semibold text-[#8b1a1a]" : "text-neutral-500"}`}
                  >
                    {gybeStatus}
                  </span>
                )}
              </span>
              <RoundingToggle mark={selected} small />
              {selected.id !== PIN_ID && (
                <button
                  onClick={() => setGate(selected.id, !selected.gate)}
                  aria-pressed={!!selected.gate}
                  aria-label={selected.gate ? "Make a single mark" : "Make a gate"}
                  title={selected.gate ? "Gate: tap for a single mark" : "Make a gate (two marks)"}
                  className={`flex h-8 shrink-0 items-center gap-1 rounded-md border px-1.5 text-xs font-medium ${
                    selected.gate ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-600"
                  }`}
                >
                  <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden>
                    <circle cx="3" cy="6" r="2.4" fill="currentColor" />
                    <circle cx="15" cy="6" r="2.4" fill="currentColor" />
                    <path d="M6 6 H12" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1.5 1.5" />
                  </svg>
                  <span className="hidden sm:inline">Gate</span>
                </button>
              )}
              {selected.id !== PIN_ID && (
                <button
                  onClick={() => deleteMark(selected.id)}
                  aria-label="Delete mark"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    aria-hidden
                  >
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </main>

        {/* Side panel: overlay on phones, fixed column on larger screens */}
        {panelOpen && (
          <div
            className="absolute inset-0 z-10 bg-black/20 md:hidden"
            onClick={() => setPanelOpen(false)}
          />
        )}
        <aside
          className={`absolute inset-y-0 right-0 z-20 w-[85%] max-w-sm border-l border-neutral-200 shadow-xl transition-transform md:static md:w-72 md:translate-x-0 md:shadow-none ${
            panelOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <MarkPanel onClose={() => setPanelOpen(false)} />
        </aside>
      </div>

      <nav className="flex justify-around gap-2 border-t border-neutral-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <ToolButton
          onClick={toggleStart}
          label={course.startLine ? "Remove start line" : "Add start line"}
        >
          <span className="md:hidden">
            <StartLineIcon remove={!!course.startLine} />
          </span>
          <span className="hidden md:inline">
            {course.startLine ? "Remove start" : "Start line"}
          </span>
        </ToolButton>
        <ToolButton
          active={addMode}
          onClick={() => setAddMode((v) => !v)}
          label={addMode ? "Done adding marks" : "Add marks"}
        >
          <span className="md:hidden">
            <BuoyIcon done={addMode} />
          </span>
          <span className="hidden md:inline">
            {addMode ? "Done adding" : "+ Mark"}
          </span>
        </ToolButton>
        <ToolButton
          className="md:hidden"
          onClick={() => setPanelOpen(true)}
          label={`Course order and settings (${course.marks.length} marks)`}
        >
          <ToolkitIcon count={course.marks.length} />
        </ToolButton>
      </nav>
    </div>
  );
}

function ToolButton({
  active = false,
  className = "",
  label,
  onClick,
  children,
}: {
  active?: boolean;
  className?: string;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      // Badge marks are drawn in the button's background colour.
      style={{ "--badge-ink": active ? "#171717" : "#ffffff" } as CSSProperties}
      className={`flex min-h-10 flex-1 items-center justify-center rounded-md border px-2 text-sm font-medium whitespace-nowrap ${
        active
          ? "border-neutral-900 bg-neutral-900 text-white"
          : "border-neutral-300 bg-white text-neutral-800"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-800 hover:bg-neutral-100 disabled:opacity-25 disabled:hover:bg-transparent"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}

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
function StartLineIcon({ remove }: { remove: boolean }) {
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
function BuoyIcon({ done }: { done: boolean }) {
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
function ToolkitIcon({ count }: { count: number }) {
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
