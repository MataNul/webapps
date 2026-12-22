import { useState } from 'react'

/** Drop the service worker and its caches, then load the app fresh from the server. */
async function coldBoot() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  } finally {
    // Cache-busting query so the HTML itself is not served from the browser cache.
    const url = new URL(window.location.href)
    url.searchParams.set('boot', String(Date.now()))
    window.location.replace(url.toString())
  }
}

/** The build number in the corner; tap it for debug tools. */
export function DebugMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="pointer-events-auto absolute right-2 bottom-1 flex flex-col items-end gap-1">
      {open && (
        <div className="flex w-56 flex-col gap-1 rounded-lg border border-neutral-200 bg-white p-2 text-sm shadow-lg">
          <span className="px-1 text-[11px] font-semibold tracking-wide text-neutral-500">DEBUG</span>
          <button
            onClick={() => void coldBoot()}
            className="rounded-md border border-neutral-200 px-2 py-1.5 text-left hover:bg-neutral-50"
          >
            Cold boot
            <span className="block text-[11px] text-neutral-500">Clear cached app files and reload the latest version. Keeps your course.</span>
          </button>
          <button
            onClick={() => {
              if (!window.confirm('Delete the saved course and settings, then cold boot?')) return
              localStorage.clear()
              void coldBoot()
            }}
            className="rounded-md border border-neutral-200 px-2 py-1.5 text-left text-[#8b1a1a] hover:bg-neutral-50"
          >
            Reset app data
            <span className="block text-[11px] text-neutral-500">Deletes the saved course and settings too.</span>
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Debug menu"
        className="rounded bg-white/80 px-1 text-[10px] text-neutral-500 select-none"
      >
        {__BUILD__}
      </button>
    </div>
  )
}
