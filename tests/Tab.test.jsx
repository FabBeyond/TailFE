import { useEffect } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { dir, file } from "./helpers.js"
import { SettingsProvider, useSettings } from "../src/renderer/src/hooks/useSettings.jsx"
import { UIProvider, useUI } from "../src/renderer/src/hooks/useUI.jsx"
import { getFileIcon } from "../src/renderer/src/utils/fileIcons.js"
import { FolderSettingsProvider } from "../src/renderer/src/hooks/useFolderSettings.jsx"
import Tab from "../src/renderer/src/components/Tab.jsx"

let tabs
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/utils/fileIcons.js", async (importOriginal) => {
  const original = await importOriginal()
  return { ...original, getFileIcon: vi.fn(original.getFileIcon) }
})

const spy = {}
function SettingsSpy() {
  const value = useSettings()
  useEffect(() => {
    spy.settings = value
  })
  return null
}

function UISpy() {
  const value = useUI()
  useEffect(() => {
    spy.ui = value
  })
  return null
}

function setup(files, initialSettings, folders, tabOverrides = {}) {
  tabs = {
    activeTab: "1",
    getFiles: () => files,
    getPath: () => "/home/user",
    selectedFiles: [],
    setSelectedFiles: vi.fn(),
    cursor: null,
    setCursor: vi.fn(),
    refresh: vi.fn(),
    navigate: vi.fn(),
    ...tabOverrides
  }
  return render(
    <SettingsProvider initialSettings={initialSettings}>
      <FolderSettingsProvider initial={folders}>
        <UIProvider>
          <Tab />
          <SettingsSpy />
          <UISpy />
        </UIProvider>
      </FolderSettingsProvider>
    </SettingsProvider>
  )
}

const shownNames = (container) =>
  [...container.querySelectorAll(".file .file-name p")].map((p) => p.textContent)

const files = [
  file("b.txt", 300),
  dir("zeta"),
  file(".hidden"),
  file("a10.txt", 100),
  file("a2.txt", 200)
]

// Sorting and resizing change settings, which SettingsProvider saves after a delay
beforeEach(() => {
  window.api.saveSettings = vi.fn(async () => ({ success: true }))
  window.api.saveFolderSettings = vi.fn(async () => ({ success: true }))
})

describe("file list", () => {
  it("sorts by name with folders on top and hides dot files by default", () => {
    const { container } = setup(files)
    expect(shownNames(container)).toEqual(["zeta", "a2.txt", "a10.txt", "b.txt"])
  })

  it("shows dot files when enabled", () => {
    const { container } = setup(files, { showDotFiles: true })
    expect(shownNames(container)).toContain(".hidden")
  })

  it("mixes folders in when foldersOnTop is off", () => {
    const { container } = setup(files, { foldersOnTop: false })
    expect(shownNames(container)).toEqual(["a2.txt", "a10.txt", "b.txt", "zeta"])
  })

  it("hides files whose type is excluded", () => {
    const { container } = setup(files, { typeExclusions: [".txt"] })
    expect(shownNames(container)).toEqual(["zeta"])
  })

  it("builds full paths from the tab path", () => {
    const { container } = setup([file("a.txt")])
    expect(container.querySelector(".file").dataset.id).toBe("/home/user/a.txt")
  })
})

describe("headers", () => {
  it("renders all columns", () => {
    setup(files)
    for (const label of ["Name", "Size", "Last Modified"])
      expect(screen.getByText(label)).toBeTruthy()
  })

  it("clicking another column sorts by it ascending", () => {
    const { container } = setup(files)
    fireEvent.click(screen.getByText("Size"))
    expect(spy.settings.sortingMode).toEqual({ key: "size", desc: false })
    expect(shownNames(container)).toEqual(["zeta", "a10.txt", "a2.txt", "b.txt"])
  })

  it("clicking the active column toggles the direction", () => {
    setup(files)
    fireEvent.click(screen.getByText("Name"))
    expect(spy.settings.sortingMode).toEqual({ key: "name", desc: true })
    fireEvent.click(screen.getByText("Name"))
    expect(spy.settings.sortingMode).toEqual({ key: "name", desc: false })
  })

  it("shows the sort arrow only on the active column", () => {
    const { container } = setup(files)
    const headers = [...container.querySelectorAll(".file-header")]
    expect(headers.map((h) => !!h.querySelector("svg"))).toEqual([true, false, false, false])
  })

  it("has resize handles only for sized columns", () => {
    const { container } = setup(files)
    expect(container.querySelectorAll(".files-headers .resize-handle")).toHaveLength(3)
  })

  it("dragging a handle resizes that column", () => {
    const { container } = setup(files)
    const handle = container.querySelector(".files-headers .resize-handle")
    fireEvent.mouseDown(handle, { clientX: 100 })
    fireEvent.mouseMove(window, { clientX: 150 })
    fireEvent.mouseUp(window)
    expect(spy.settings.columnWidths).toEqual({ nameCol: 350, sizeCol: 150, typeCol: 120 })
  })
})

describe("categorize by date modified", () => {
  const at = (name, iso, isDirectory = false) => ({
    ...(isDirectory ? dir(name) : file(name)),
    lastModified: new Date(iso)
  })
  // "# Label" for a category heading, the file name otherwise, in screen order
  const listing = (container) =>
    [...container.querySelectorAll(".file-list > *")].map((el) =>
      el.classList.contains("file-category")
        ? `# ${el.textContent}`
        : el.querySelector(".file-name p").textContent
    )

  // only Date is faked, so Tab's minute timer keeps using real timers
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }))
  afterEach(() => vi.useRealTimers())

  // Friday 2026-06-19: this week starts Mon 06-15, last week Mon 06-08
  const friday = () => vi.setSystemTime(new Date("2026-06-19T12:00:00"))
  const spread = [
    at("old.txt", "2020-03-01T10:00:00"),
    at("feb.txt", "2026-02-02T10:00:00"),
    at("may.txt", "2026-05-20T10:00:00"),
    at("early-june.txt", "2026-06-03T10:00:00"),
    at("last-wed.txt", "2026-06-10T10:00:00"),
    at("tue.txt", "2026-06-16T10:00:00"),
    at("thu.txt", "2026-06-18T23:59:00"),
    at("midnight.txt", "2026-06-19T00:00:00"),
    at("now.txt", "2026-06-19T11:00:00")
  ]

  it("groups files under date headings in order", () => {
    friday()
    const { container } = setup(spread, { categorizeDays: true })
    expect(listing(container)).toEqual([
      "# Today",
      "midnight.txt",
      "now.txt",
      "# Yesterday",
      "thu.txt",
      "# This week",
      "tue.txt",
      "# Last week",
      "last-wed.txt",
      "# This month",
      "early-june.txt",
      "# Last month",
      "may.txt",
      "# This year",
      "feb.txt",
      "# A long time ago",
      "old.txt"
    ])
  })

  it("leaves out empty categories", () => {
    friday()
    const { container } = setup(
      [at("now.txt", "2026-06-19T11:00:00"), at("old.txt", "2020-01-01")],
      {
        categorizeDays: true
      }
    )
    expect(listing(container)).toEqual(["# Today", "now.txt", "# A long time ago", "old.txt"])
  })

  it("leaves out a heading whose files are all excluded", () => {
    friday()
    const { container } = setup(
      [at("now.png", "2026-06-19T11:00:00"), at("old.txt", "2020-01-01")],
      { categorizeDays: true, typeExclusions: [".png"] }
    )
    expect(listing(container)).toEqual(["# A long time ago", "old.txt"])
  })

  it("sorts inside each category, with folders on top", () => {
    friday()
    const { container } = setup(
      [
        at("b.txt", "2026-06-19T09:00:00"),
        at("a.txt", "2026-06-19T10:00:00"),
        at("zeta", "2026-06-19T08:00:00", true)
      ],
      { categorizeDays: true }
    )
    expect(listing(container)).toEqual(["# Today", "zeta", "a.txt", "b.txt"])
  })

  it("still hides dot files", () => {
    friday()
    const { container } = setup(
      [at(".hidden", "2026-06-19T09:00:00"), at("a.txt", "2026-06-19T09:00:00")],
      {
        categorizeDays: true
      }
    )
    expect(listing(container)).toEqual(["# Today", "a.txt"])
  })

  // regression: lastWeek used to be built from today's month, so when this week
  // started in the previous month, "last week" landed in the future
  it("finds last week when this week started in the previous month", () => {
    vi.setSystemTime(new Date("2026-07-01T12:00:00")) // Wed; week began Mon 06-29
    const { container } = setup([at("june-24.txt", "2026-06-24T10:00:00")], {
      categorizeDays: true
    })
    expect(listing(container)).toEqual(["# Last week", "june-24.txt"])
  })

  it("shows a flat sorted list when off", () => {
    friday()
    const { container } = setup(spread.slice(0, 3), { categorizeDays: false })
    expect(listing(container)).toEqual(["feb.txt", "may.txt", "old.txt"])
  })

  it.each([
    ["a folder override turns it on", false, { categorizeDays: true }, true],
    ["a folder override turns it off", true, { categorizeDays: false }, false],
    ["no override falls back to the global setting", true, {}, true]
  ])("%s", (_, global, folder, expectHeadings) => {
    friday()
    const { container } = setup(
      [at("now.txt", "2026-06-19T11:00:00")],
      { categorizeDays: global },
      { "/home/user": folder }
    )
    expect(container.querySelector(".file-category") !== null).toBe(expectHeadings)
  })

  it("ignores overrides for other folders", () => {
    friday()
    const { container } = setup(
      [at("now.txt", "2026-06-19T11:00:00")],
      { categorizeDays: false },
      { "/somewhere/else": { categorizeDays: true } }
    )
    expect(container.querySelector(".file-category")).toBeNull()
  })
})

describe.each([
  ["flat list", false],
  ["categorized list", true]
])("row state in the %s", (_, categorizeDays) => {
  const entries = [file("a.txt"), file("b.txt"), dir("docs")]
  const rowFor = (container, name) => container.querySelector(`.file[data-id="/home/user/${name}"]`)
  const render = (selectedFiles = [], cursor = null) =>
    setup(entries, { categorizeDays }, undefined, { selectedFiles, cursor })

  it("marks only the selected rows", () => {
    const { container } = render(["/home/user/a.txt"])
    expect(rowFor(container, "a.txt").classList.contains("selected")).toBe(true)
    expect(rowFor(container, "b.txt").classList.contains("selected")).toBe(false)
  })

  it("click selects the row", () => {
    const { container } = render()
    fireEvent.click(rowFor(container, "b.txt"))
    expect(tabs.setSelectedFiles).toHaveBeenCalledWith(["/home/user/b.txt"])
  })

  it("click moves the cursor to the row", () => {
    const { container } = render()
    fireEvent.click(rowFor(container, "b.txt"))
    expect(tabs.setCursor).toHaveBeenCalledWith("/home/user/b.txt")
  })

  it("marks only the row under the cursor", () => {
    const { container } = render([], "/home/user/b.txt")
    expect(rowFor(container, "b.txt").classList.contains("cursor")).toBe(true)
    expect(rowFor(container, "a.txt").classList.contains("cursor")).toBe(false)
    expect(rowFor(container, "b.txt").classList.contains("selected")).toBe(false)
  })

  it("double-click navigates into folders", () => {
    const { container } = render()
    fireEvent.doubleClick(rowFor(container, "docs"))
    expect(tabs.navigate).toHaveBeenCalledWith("1", "/home/user/docs")
  })

  it("renames the single selected file", () => {
    render(["/home/user/a.txt"])
    act(() => spy.ui.setRenaming(true))
    const inputs = screen.getAllByRole("textbox")
    expect(inputs).toHaveLength(1)
    expect(inputs[0].value).toBe("a.txt")
  })

  it("does not rename a multi-selection", () => {
    render(["/home/user/a.txt", "/home/user/b.txt"])
    act(() => spy.ui.setRenaming(true))
    expect(screen.queryByRole("textbox")).toBeNull()
  })

  it("highlights the typed prefix only on matching rows", () => {
    const { container } = render()
    act(() => {
      spy.ui.setCurMode("insert")
      spy.ui.setKdbSearchLet("a")
    })
    const highlighted = [...container.querySelectorAll(".file")]
      .filter((el) => el.querySelector(".insert-typed"))
      .map((el) => el.dataset.id)
    expect(highlighted).toEqual(["/home/user/a.txt"])
  })

  it("does not highlight outside insert mode", () => {
    const { container } = render()
    act(() => spy.ui.setKdbSearchLet("a"))
    expect(container.querySelector(".insert-typed")).toBeNull()
  })
})

describe("re-rendering rows", () => {
  const entries = [file("a.txt"), file("b.txt"), file("c.txt")]
  const renders = () => vi.mocked(getFileIcon).mock.calls.length

  it.each([
    ["flat list", false],
    ["categorized list", true]
  ])("typing in insert mode only re-renders matching rows in the %s", (_, categorizeDays) => {
    setup(entries, { categorizeDays })
    act(() => spy.ui.setCurMode("insert"))
    const before = renders()
    act(() => spy.ui.setKdbSearchLet("a"))
    expect(renders() - before).toBe(1)
  })

  it("opening an unrelated UI panel does not re-render rows", () => {
    setup(entries)
    const before = renders()
    act(() => spy.ui.setOverlay({ type: "settings" }))
    expect(renders()).toBe(before)
  })
})
