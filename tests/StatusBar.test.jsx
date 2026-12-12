import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import StatusBar from "../src/renderer/src/components/StatusBar.jsx"
import { dir, file } from "./helpers.js"

let ui, tabs, settings
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/hooks/useSettings.jsx", () => ({ useSettings: () => settings }))

function setup(entries = [], { insertMode = false, showDotFiles = false } = {}) {
  ui = { insertMode }
  settings = { showDotFiles }
  tabs = {
    activeTab: "1",
    getFiles: vi.fn(() => entries)
  }
  return render(<StatusBar />)
}

beforeEach(() => vi.clearAllMocks())

describe("counts", () => {
  it("shows zero files and directories for an empty folder", () => {
    setup([])
    expect(screen.getByText("0 Files")).toBeTruthy()
    expect(screen.getByText("0 Directories")).toBeTruthy()
  })

  it("counts files and directories separately", () => {
    setup([file("a.txt"), file("b.png"), file("c"), dir("src"), dir("docs")])
    expect(screen.getByText("3 Files")).toBeTruthy()
    expect(screen.getByText("2 Directories")).toBeTruthy()
  })

  it("reads the files of the active tab", () => {
    setup([file("a.txt")])
    expect(tabs.getFiles).toHaveBeenCalledWith("1")
  })

  it("leaves out dotfiles when they are hidden", () => {
    setup([file(".bashrc"), file("notes.md"), dir(".config"), dir("src")])
    expect(screen.getByText("1 Files")).toBeTruthy()
    expect(screen.getByText("1 Directories")).toBeTruthy()
  })

  it("includes dotfiles when they are shown", () => {
    setup([file(".bashrc"), file("notes.md"), dir(".config"), dir("src")], {
      showDotFiles: true
    })
    expect(screen.getByText("2 Files")).toBeTruthy()
    expect(screen.getByText("2 Directories")).toBeTruthy()
  })
})

describe("mode indicator", () => {
  it.each([
    [false, "NORMAL"],
    [true, "INSERT"]
  ])("with insertMode=%s shows %s", (insertMode, label) => {
    const { container } = setup([], { insertMode })
    expect(container.querySelector(".mode-indicator").textContent).toBe(label)
  })
})
