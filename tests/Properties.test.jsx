import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { file, mockApi } from "./helpers.js"
import Properties from "../src/renderer/src/components/Modals/Properties.jsx"

let tabs, ui
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))

function renderFor(entry, path, overlay = { type: "properties", path }) {
  ui = { overlay, setOverlay: vi.fn() }
  tabs = {
    activeTab: "1",
    selectedFiles: [path],
    getTargets: () => [path],
    getSelectedEntry: (_, p) => (p === path ? entry : undefined)
  }
  return render(<Properties />)
}

beforeEach(() => {
  // readDir fails on anything that isn't a folder, so Contents shows "Unknown"
  mockApi({ readDir: vi.fn(async () => ({ error: "ENOTDIR" })) })
})

describe("Properties", () => {
  it("shows the entry the overlay names, not the first selected one", () => {
    ui = { overlay: { type: "properties", path: "/home/b.txt" }, setOverlay: vi.fn() }
    const entries = { "/home/a.txt": file("a.txt"), "/home/b.txt": file("b.txt") }
    tabs = {
      activeTab: "1",
      selectedFiles: ["/home/a.txt", "/home/b.txt"],
      getTargets: () => ["/home/a.txt", "/home/b.txt"],
      getSelectedEntry: (_, path) => entries[path]
    }
    render(<Properties />)
    expect(screen.getByText("b.txt")).toBeTruthy()
    expect(screen.queryByText("a.txt")).toBeNull()
  })

  it.each([
    ["no overlay", null],
    ["another overlay", { type: "settings" }]
  ])("renders nothing with %s open", (_, overlay) => {
    const { container } = renderFor(file("a.txt"), "/home/a.txt", overlay)
    expect(container.innerHTML).toBe("")
  })

  it("renders nothing when the entry no longer exists", () => {
    const { container } = renderFor(undefined, "/home/gone.txt")
    expect(container.innerHTML).toBe("")
  })

  it("the close button closes it", async () => {
    const { container } = renderFor(file("a.txt"), "/home/a.txt")
    await screen.findByText("Unknown")
    fireEvent.click(container.querySelector(".close-button"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking the backdrop closes it, clicking the panel does not", async () => {
    const { container } = renderFor(file("a.txt"), "/home/a.txt")
    await screen.findByText("Unknown")
    fireEvent.click(container.querySelector(".properties-container"))
    expect(ui.setOverlay).not.toHaveBeenCalled()
    fireEvent.click(container.querySelector(".properties-blocker"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  // read-dir returns null size and date when stat fails, e.g. for a broken symlink
  it("renders an entry with no size or date", async () => {
    const brokenLink = { name: "link", isDirectory: false, size: null, lastModified: null }
    renderFor(brokenLink, "/home/link")

    expect(screen.getByText("Last Modified")).toBeTruthy()
    expect(await screen.findByText("Unknown")).toBeTruthy()
  })

  describe("copy button", () => {
    const realClipboard = navigator.clipboard
    let writeText

    beforeEach(() => {
      writeText = vi.fn(async () => {})
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true
      })
    })
    afterEach(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: realClipboard,
        configurable: true
      })
    })

    it("writes the path to the clipboard", async () => {
      const { container } = renderFor(file("a.txt"), "/home/a.txt")
      await screen.findByText("Unknown")

      fireEvent.click(container.querySelector(".property-copy-button"))

      await waitFor(() => expect(writeText).toHaveBeenCalledWith("/home/a.txt"))
    })
  })
})
