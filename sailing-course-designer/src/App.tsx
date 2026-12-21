export default function App() {
  return (
    <div className="flex h-dvh flex-col bg-sky-900 text-white">
      <header className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <h1 className="text-lg font-semibold">Sailing Course Designer</h1>
      </header>

      <main className="relative flex-1 overflow-hidden bg-sky-700">
        <svg className="h-full w-full" viewBox="-500 -500 1000 1000" preserveAspectRatio="xMidYMid meet">
          {/* Course canvas — editor comes in the next phase */}
          <text x="0" y="0" textAnchor="middle" fill="white" fontSize="40" opacity="0.7">
            Course canvas
          </text>
        </svg>
      </main>

      <nav className="flex justify-around border-t border-sky-800 bg-sky-950 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <span className="py-2 text-sm opacity-60">Toolbar</span>
      </nav>
    </div>
  )
}
