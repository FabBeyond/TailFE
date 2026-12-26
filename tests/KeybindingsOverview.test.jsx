import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import KeybindingsOverview from "../src/renderer/src/components/Modals/KeybindingsOverview.jsx"

let ui
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))

beforeEach(() => {
  ui = { overlay: { type: "keybinds" }, setOverlay: vi.fn() }
})

function categories(container) {
  const result = {}
  let current
  for (const el of container.querySelector(".keybinds-list").children) {
    if (el.classList.contains("keybindings-category")) {
      current = el.textContent
      result[current] = []
    } else {
      const [key, desc] = el.querySelectorAll("p")
      result[current].push({ key: key.textContent, desc: desc.textContent })
    }
  }
  return result
}

describe("KeybindingsOverview", () => {
  it.each([
    ["no overlay", null],
    ["another overlay", { type: "settings" }]
  ])("renders nothing with %s open", (_, overlay) => {
    ui.overlay = overlay
    const { container } = render(<KeybindingsOverview />)
    expect(container.innerHTML).toBe("")
  })

  it("groups the bindings by mode", () => {
    const { container } = render(<KeybindingsOverview />)
    expect(Object.keys(categories(container))).toEqual(["Normal mode", "Visual mode"])
  })

  it("shows each key next to what it does", () => {
    const { container } = render(<KeybindingsOverview />)
    const normal = categories(container)["Normal mode"]
    expect(normal).toContainEqual({ key: "?", desc: "Show keybind overview" })
    expect(normal).toContainEqual({ key: "dd", desc: "Delete selected file(s)" })
  })

  it("every binding has a key and a description", () => {
    const { container } = render(<KeybindingsOverview />)
    for (const bindings of Object.values(categories(container))) {
      expect(bindings.length).toBeGreaterThan(0)
      for (const { key, desc } of bindings) {
        expect(key).not.toBe("")
        expect(desc).not.toBe("")
      }
    }
  })

  it("lists no key twice within a mode", () => {
    const { container } = render(<KeybindingsOverview />)
    for (const bindings of Object.values(categories(container))) {
      const keys = bindings.map((b) => b.key)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it("the close button closes it", () => {
    const { container } = render(<KeybindingsOverview />)
    fireEvent.click(container.querySelector(".close-button"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking the backdrop closes it", () => {
    const { container } = render(<KeybindingsOverview />)
    fireEvent.click(container.querySelector(".properties-blocker"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking inside the modal does not close it", () => {
    render(<KeybindingsOverview />)
    fireEvent.click(screen.getByText("Keybinding List"))
    expect(ui.setOverlay).not.toHaveBeenCalled()
  })
})
