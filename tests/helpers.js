import { useEffect } from "react"
import { useUI } from "../src/renderer/src/hooks/useUI.jsx"
import { vi } from "vitest"

// Stand-in for the preload bridge. paths.js reads platform on import,
// so tests that need another platform reset modules and re-import.
export function mockApi(overrides = {}) {
  window.api = {
    platform: "linux",
    readDir: vi.fn(async () => []),
    statEntries: vi.fn(async () => []),
    deleteFile: vi.fn(async () => ({ success: true })),
    createFolder: vi.fn(async (dir) => ({ path: `${dir}/New Folder` })),
    rename: vi.fn(async () => ({ success: true })),
    openFile: vi.fn(async () => ({ success: true })),
    getPath: vi.fn(async (name) => ({ path: `/home/user/${name}` })),
    move: vi.fn(async () => ({ success: true })),
    listDrives: vi.fn(async () => []),
    setWatchedDirs: vi.fn(),
    onDirChanged: vi.fn(() => () => {}),
    ...overrides
  }
  return window.api
}

export async function importForPlatform(platform, modulePath) {
  vi.resetModules()
  window.api = { ...window.api, platform }
  return import(modulePath)
}

export function deferred() {
  let resolve
  const promise = new Promise((r) => (resolve = r))
  return { promise, resolve }
}

export const dir = (name) => ({ name, isDirectory: true, size: 4096, lastModified: new Date(0) })
export const file = (name, size = 10) => ({
  name,
  isDirectory: false,
  size,
  lastModified: new Date(0)
})

// jsdom does no layout, so offsetParent is always null and every element looks
// hidden. This makes it null only under display:none or [hidden], like a browser.
export function stubOffsetParent() {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent")
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get() {
      for (let el = this; el; el = el.parentElement) {
        if (el.hidden || el.style.display === "none") return null
      }
      return this.parentElement
    }
  })
  return () => Object.defineProperty(HTMLElement.prototype, "offsetParent", original)
}

export function OpenOverlay({ overlay }) {
  const { setOverlay } = useUI()
  useEffect(() => setOverlay(overlay), [setOverlay, overlay])
  return null
}

export const SETTINGS_OVERLAY = { type: "settings" }
