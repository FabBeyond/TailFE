import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { deferred, mockApi } from "./helpers.js"
import OpenWith from "../src/renderer/src/components/Modals/OpenWith.jsx"

let ui
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))

const APPS = [
  { id: "gimp.desktop", name: "GIMP" },
  { id: "org.gnome.eog.desktop", name: "Image Viewer" }
]

beforeEach(() => {
  mockApi({
    listApps: vi.fn(async () => ({ apps: APPS })),
    openWith: vi.fn(async () => ({ success: true }))
  })
})

function renderFor(overlay) {
  ui = { overlay, setOverlay: vi.fn() }
  return render(<OpenWith />)
}

const PATH = "/home/user/photo.png"
const openOverlay = (path = PATH) => ({ type: "openwith", path })

describe("OpenWith", () => {
  it.each([
    ["no overlay", null],
    ["another overlay", { type: "settings" }]
  ])("renders nothing and lists no apps with %s open", (_, overlay) => {
    const { container } = renderFor(overlay)
    expect(container.innerHTML).toBe("")
    expect(window.api.listApps).not.toHaveBeenCalled()
  })

  it("asks for the apps that can open the file", async () => {
    renderFor(openOverlay())
    await screen.findByText("GIMP")
    expect(window.api.listApps).toHaveBeenCalledWith(PATH)
  })

  it("lists every app by name", async () => {
    renderFor(openOverlay())
    expect(await screen.findByText("GIMP")).toBeTruthy()
    expect(screen.getByText("Image Viewer")).toBeTruthy()
  })

  it("renders nothing while the apps are still loading", () => {
    window.api.listApps = vi.fn(() => new Promise(() => {}))
    const { container } = renderFor(openOverlay())
    expect(container.innerHTML).toBe("")
  })

  it("clicking an app opens the file with it", async () => {
    renderFor(openOverlay())
    fireEvent.click(await screen.findByText("Image Viewer"))
    expect(window.api.openWith).toHaveBeenCalledWith(PATH, "org.gnome.eog.desktop")
  })

  it("shows an empty list when the lookup returns no apps", async () => {
    window.api.listApps = vi.fn(async () => ({ error: "ENOENT" }))
    const { container } = renderFor(openOverlay())
    await screen.findByText("Open with")
    expect(container.querySelector(".openwith-content").children).toHaveLength(0)
  })

  it("the close button closes it", async () => {
    const { container } = renderFor(openOverlay())
    await screen.findByText("GIMP")
    fireEvent.click(container.querySelector(".close-button"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking the backdrop closes it", async () => {
    const { container } = renderFor(openOverlay())
    await screen.findByText("GIMP")
    fireEvent.click(container.querySelector(".properties-blocker"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking inside the modal does not close it", async () => {
    const { container } = renderFor(openOverlay())
    await screen.findByText("GIMP")
    fireEvent.click(container.querySelector(".openwith-modal"))
    expect(ui.setOverlay).not.toHaveBeenCalled()
  })

  it("shows the apps for the newest file when an older lookup finishes late", async () => {
    const slow = deferred()
    window.api.listApps = vi.fn((path) =>
      path === "/a.png" ? slow.promise : Promise.resolve({ apps: [{ id: "b", name: "For B" }] })
    )
    const { rerender } = renderFor(openOverlay("/a.png"))
    ui = { ...ui, overlay: openOverlay("/b.png") }
    rerender(<OpenWith />)
    await screen.findByText("For B")
    await act(async () => slow.resolve({ apps: [{ id: "a", name: "For A" }] }))
    expect(screen.queryByText("For A")).toBeNull()
    expect(screen.getByText("For B")).toBeTruthy()
  })

  it("opens the newest file when the overlay switches files", async () => {
    const { rerender } = renderFor(openOverlay("/a.png"))
    await screen.findByText("GIMP")
    ui = { ...ui, overlay: openOverlay("/b.png") }
    rerender(<OpenWith />)
    fireEvent.click(await screen.findByText("GIMP"))
    expect(window.api.openWith).toHaveBeenCalledWith("/b.png", "gimp.desktop")
  })
})
