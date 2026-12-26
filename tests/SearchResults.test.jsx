import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import SearchResults from "../src/renderer/src/components/Modals/SearchResults.jsx"

let search, settings, tabs, ui
vi.mock("../src/renderer/src/hooks/useSearch.jsx", () => ({ useSearch: () => search }))
vi.mock("../src/renderer/src/hooks/useSettings.jsx", () => ({ useSettings: () => settings }))
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))

const result = (path, extra = {}) => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  isDirectory: false,
  ...extra
})

beforeEach(() => {
  search = { results: [], done: true, term: "" }
  settings = { darkenDotFiles: true }
  tabs = { activeTab: "tab-1", navigate: vi.fn() }
  ui = { overlay: { type: "searchresults" }, setOverlay: vi.fn() }
})

function renderWith(overrides = {}) {
  search = { ...search, ...overrides }
  return render(<SearchResults />)
}

function highlighted(nameEl) {
  let offset = 0
  let found = null
  const walker = document.createTreeWalker(nameEl, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent
    if (text && node.parentElement.classList.contains("insert-typed")) {
      if (!found) found = { at: offset, text: "" }
      if (found.at + found.text.length === offset) found.text += text
    }
    offset += text.length
  }
  return found
}

describe("SearchResults", () => {
  it.each([
    ["no overlay", null],
    ["another overlay", { type: "settings" }]
  ])("renders nothing with %s open", (_, overlay) => {
    ui.overlay = overlay
    const { container } = renderWith()
    expect(container.innerHTML).toBe("")
  })

  it("says it is searching while a search with no results yet is running", () => {
    renderWith({ done: false, term: "x" })
    expect(screen.getByText("Searching...")).toBeTruthy()
    expect(screen.queryByText("No results found")).toBeNull()
  })

  it("says nothing was found when a search finished without results", () => {
    renderWith({ done: true, term: "x" })
    expect(screen.getByText("No results found")).toBeTruthy()
    expect(screen.queryByText("Searching...")).toBeNull()
  })

  it("lists results and says it is still searching while more may come", () => {
    const { container } = renderWith({
      done: false,
      term: "rep",
      results: [result("/home/report.txt"), result("/home/repo", { isDirectory: true })]
    })
    expect(container.querySelectorAll(".search-res-file")).toHaveLength(2)
    expect(screen.getByText("Searching...")).toBeTruthy()
  })

  it("stops saying it is searching once the search is done", () => {
    renderWith({ done: true, term: "rep", results: [result("/home/report.txt")] })
    expect(screen.queryByText("Searching...")).toBeNull()
    expect(screen.queryByText("No results found")).toBeNull()
  })

  it("shows the full path of every result", () => {
    const { container } = renderWith({ term: "rep", results: [result("/home/docs/report.txt")] })
    expect(container.querySelector(".name").textContent).toBe("/home/docs/report.txt")
  })

  it.each([
    ["in the middle of the name", "/home/docs/report.txt", "port"],
    ["at the start of the name", "/home/docs/report.txt", "rep"],
    ["across the extension", "/home/docs/report.txt", "rt.tx"],
    ["in a folder name", "/home/docs/reports", "port"]
  ])("highlights the term %s", (_, path, term) => {
    const isDirectory = !path.includes(".")
    const { container } = renderWith({ term, results: [result(path, { isDirectory })] })
    const name = path.slice(path.lastIndexOf("/") + 1)
    const expectedAt = path.length - name.length + name.indexOf(term)
    expect(highlighted(container.querySelector(".name"))).toEqual({ at: expectedAt, text: term })
  })

  it("highlights the term in the file name, not in a parent folder that also contains it", () => {
    const path = "/docs/docs.txt"
    const { container } = renderWith({ term: "docs", results: [result(path)] })
    expect(highlighted(container.querySelector(".name"))).toEqual({ at: 6, text: "docs" })
  })

  it("clicking a folder result opens that folder in the active tab", () => {
    const { container } = renderWith({
      term: "repo",
      results: [result("/home/repo", { isDirectory: true })]
    })
    fireEvent.click(container.querySelector(".search-res-file"))
    expect(tabs.navigate).toHaveBeenCalledWith("tab-1", "/home/repo")
  })

  it("clicking a file result opens the folder that contains it", () => {
    const { container } = renderWith({ term: "rep", results: [result("/home/docs/report.txt")] })
    fireEvent.click(container.querySelector(".search-res-file"))
    expect(tabs.navigate).toHaveBeenCalledWith("tab-1", "/home/docs")
  })

  it("darkens dotfiles when darkenDotFiles is on", () => {
    const { container } = renderWith({ term: "bash", results: [result("/home/.bashrc")] })
    expect(container.querySelector(".search-res-file").classList.contains("dotfile")).toBe(true)
  })

  it("does not darken dotfiles when darkenDotFiles is off", () => {
    settings.darkenDotFiles = false
    const { container } = renderWith({ term: "bash", results: [result("/home/.bashrc")] })
    expect(container.querySelector(".search-res-file").classList.contains("dotfile")).toBe(false)
  })

  it("does not darken regular files", () => {
    const { container } = renderWith({ term: "rep", results: [result("/home/report.txt")] })
    expect(container.querySelector(".search-res-file").classList.contains("dotfile")).toBe(false)
  })

  it("marks symlinks with a badge", () => {
    const { container } = renderWith({
      term: "l",
      results: [result("/home/link", { symlink: true }), result("/home/plain")]
    })
    const [link, plain] = container.querySelectorAll(".search-res-file")
    expect(link.querySelector(".file-badge")).not.toBeNull()
    expect(plain.querySelector(".file-badge")).toBeNull()
  })

  it("marks results for the search-result context menu", () => {
    const { container } = renderWith({ term: "rep", results: [result("/home/report.txt")] })
    expect(container.querySelector(".search-res-file").dataset.context).toBe("search-result")
  })

  it("the close button closes it", () => {
    const { container } = renderWith()
    fireEvent.click(container.querySelector(".close-button"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking the backdrop closes it", () => {
    const { container } = renderWith()
    fireEvent.click(container.querySelector(".properties-blocker"))
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
  })

  it("clicking inside the modal does not close it", () => {
    const { container } = renderWith()
    fireEvent.click(container.querySelector(".modal"))
    expect(ui.setOverlay).not.toHaveBeenCalled()
  })
})
