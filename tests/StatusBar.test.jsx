import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import StatusBar from "../src/renderer/src/components/StatusBar.jsx"
import { dir, file } from "./helpers.js"

let ui, tabs, settings
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/hooks/useSettings.jsx", () => ({ useSettings: () => settings }))

function setup(
  entries = [],
  { curMode = "normal", showDotFiles = false, selectedFiles = [], typeExclusions = [""] } = {}
) {
  ui = { curMode }
  settings = { showDotFiles, typeExclusions }
  tabs = {
    activeTab: "1",
    selectedFiles,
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
    expect(screen.getByText("1 File")).toBeTruthy()
    expect(screen.getByText("1 Directory")).toBeTruthy()
  })

  it("includes dotfiles when they are shown", () => {
    setup([file(".bashrc"), file("notes.md"), dir(".config"), dir("src")], {
      showDotFiles: true
    })
    expect(screen.getByText("2 Files")).toBeTruthy()
    expect(screen.getByText("2 Directories")).toBeTruthy()
  })

  it("leaves out files whose type is excluded, like the file list does", () => {
    setup([file("a.txt"), file("c.txt"), file("b.png"), dir("src"), dir("pics.png")], {
      typeExclusions: [".png"]
    })
    expect(screen.getByText("2 Files")).toBeTruthy()
    expect(screen.getByText("2 Directories")).toBeTruthy()
  })
})

describe("selection", () => {
  it("hides the selected count when nothing is selected", () => {
    setup([file("a.txt")])
    expect(screen.queryByText(/selected/)).toBeNull()
    expect(screen.queryByText("|")).toBeNull()
  })

  it("shows how many entries are selected", () => {
    setup([file("a.txt"), file("b.txt"), dir("src")], {
      selectedFiles: ["/home/user/a.txt", "/home/user/src"]
    })
    expect(screen.getByText("2 selected")).toBeTruthy()
    expect(screen.getByText("|")).toBeTruthy()
  })
})

describe("mode indicator", () => {
  it.each([
    ["normal", "NORMAL"],
    ["insert", "INSERT"],
    ["visual", "VISUAL"]
  ])("in %s mode shows %s", (curMode, label) => {
    const { container } = setup([], { curMode })
    expect(container.querySelector(".mode-indicator").textContent).toBe(label)
  })
})
