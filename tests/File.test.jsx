import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { dir, file } from "./helpers.js"
import { rename } from "../src/renderer/src/utils/fileActions.js"
import { getFileIcon } from "../src/renderer/src/utils/fileIcons.js"
import { SettingsProvider } from "../src/renderer/src/hooks/useSettings.jsx"
import File from "../src/renderer/src/components/File.jsx"

vi.mock("../src/renderer/src/utils/fileActions.js", () => ({
  openFile: vi.fn(async () => {}),
  rename: vi.fn(async () => true)
}))
vi.mock("../src/renderer/src/utils/fileIcons.js", async (importOriginal) => {
  const original = await importOriginal()
  return { ...original, getFileIcon: vi.fn(original.getFileIcon) }
})

let props
function rowProps(entry, overrides = {}) {
  return {
    file: entry,
    tabPath: "/home/user",
    onSelect: vi.fn(),
    isSelected: false,
    isCursor: false,
    setCursor: vi.fn(),
    isRenaming: false,
    setRenaming: vi.fn(),
    typed: "",
    refresh: vi.fn(),
    openEntry: vi.fn(),
    setOverlay: vi.fn(),
    ...overrides
  }
}
const row = (p) => (
  <SettingsProvider>
    <File {...p} />
  </SettingsProvider>
)

function setup(entry, overrides) {
  props = rowProps(entry, overrides)
  return render(row(props))
}

beforeEach(() => vi.clearAllMocks())

describe("rendering", () => {
  it("shows name and readable size for files", () => {
    const { container } = setup(file("notes.md", 1500))
    expect(container.querySelector(".name").textContent).toBe("notes.md")
    expect(container.querySelector(".name").title).toBe("notes.md")
    expect(screen.getByText("1.5 KB")).toBeTruthy()
  })

  it("hides the size for folders", () => {
    const { container } = setup(dir("docs"))
    expect(container.querySelector(".file-size").textContent).toBe("")
  })

  it("renders entries with no size or date", () => {
    const { container } = setup({
      name: "link",
      isDirectory: false,
      size: null,
      lastModified: null
    })
    expect(container.querySelector(".file-size").textContent).toBe("")
    expect(container.querySelector(".file-last-modified").textContent).toBe("")
  })

  it("shows a relative modified time", () => {
    const { container } = setup({ ...file("a"), lastModified: new Date() })
    expect(container.querySelector(".file-last-modified").textContent).toMatch(/now|second/)
  })

  it("exposes data attributes for the context menu and drag", () => {
    const { container } = setup(dir("docs"))
    const el = container.querySelector(".file")
    expect(el.dataset).toMatchObject({
      context: "file",
      id: "/home/user/docs",
      isDirectory: "true"
    })
  })

  it("marks the entry as selected", () => {
    const { container } = setup(file("a.txt"), { isSelected: true })
    expect(container.querySelector(".file").classList.contains("selected")).toBe(true)
  })

  it("is not marked as selected otherwise", () => {
    const { container } = setup(file("a.txt"))
    expect(container.querySelector(".file").classList.contains("selected")).toBe(false)
  })

  it("marks the entry under the cursor", () => {
    const { container } = setup(file("a.txt"), { isCursor: true })
    expect(container.querySelector(".file").classList.contains("cursor")).toBe(true)
  })

  it("is not marked as the cursor otherwise", () => {
    const { container } = setup(file("a.txt"))
    expect(container.querySelector(".file").classList.contains("cursor")).toBe(false)
  })

  it("shows a badge for symlinks", () => {
    const { container } = setup({ ...file("link"), symlink: true })
    expect(container.querySelector(".file-badge")).not.toBeNull()
  })
})

describe("clicking", () => {
  it("click selects only this entry", () => {
    setup(file("a.txt"))
    fireEvent.click(screen.getByText("a.txt"))
    expect(props.onSelect).toHaveBeenCalledWith(["/home/user/a.txt"])
  })

  it("click moves the cursor to this entry", () => {
    setup(file("a.txt"))
    fireEvent.click(screen.getByText("a.txt"))
    expect(props.setCursor).toHaveBeenCalledWith("/home/user/a.txt")
  })

  it("double-click opens the entry by its full path", () => {
    setup(dir("docs"))
    fireEvent.doubleClick(screen.getByText("docs"))
    expect(props.openEntry).toHaveBeenCalledWith("/home/user/docs")
  })
})

describe("typed prefix highlighting", () => {
  const typedText = (container) =>
    [...container.querySelectorAll(".insert-typed")].map((el) => el.textContent).join("")

  it("highlights the typed prefix", () => {
    const { container } = setup(file("notes.md"), { typed: "no" })
    expect(typedText(container)).toBe("no")
  })

  it("highlights across the truncation split", () => {
    const { container } = setup(file("notes.md"), { typed: "notes" })
    expect(typedText(container)).toBe("notes")
    expect(container.querySelector(".name").textContent).toBe("notes.md")
  })

  it("does not highlight non-matching names", () => {
    const { container } = setup(file("notes.md"), { typed: "x" })
    expect(container.querySelector(".insert-typed")).toBeNull()
  })

  it("does not highlight without typed text", () => {
    const { container } = setup(file("notes.md"))
    expect(container.querySelector(".insert-typed")).toBeNull()
  })
})

describe("renaming", () => {
  const renaming = { isRenaming: true, isSelected: true }
  const input = () => screen.getByRole("textbox")

  it("shows an input with the current name", () => {
    setup(file("a.txt"), renaming)
    expect(input().value).toBe("a.txt")
  })

  it("shows no input when not renaming", () => {
    setup(file("a.txt"), { isSelected: true })
    expect(screen.queryByRole("textbox")).toBeNull()
  })

  it("Enter renames, ends renaming and selects the new path", async () => {
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value: "b.txt" } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await waitFor(() => expect(props.setRenaming).toHaveBeenCalledWith(false))
    expect(rename).toHaveBeenCalledWith(
      "/home/user/a.txt",
      "/home/user/b.txt",
      props.refresh,
      expect.anything()
    )
    expect(props.setOverlay).not.toHaveBeenCalled()
    expect(props.onSelect).toHaveBeenCalledWith(["/home/user/b.txt"])
  })

  it("Enter moves the cursor to the renamed file", async () => {
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value: "b.txt" } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await waitFor(() => expect(props.setCursor).toHaveBeenCalledWith("/home/user/b.txt"))
  })

  it("Enter with only spaces does not rename", async () => {
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value: "   " } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await new Promise((r) => setTimeout(r, 0))
    expect(rename).not.toHaveBeenCalled()
  })

  it("keeps the selection when the rename fails", async () => {
    vi.mocked(rename).mockResolvedValueOnce(false)
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value: "b.txt" } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await waitFor(() => expect(props.setRenaming).toHaveBeenCalledWith(false))
    expect(props.onSelect).not.toHaveBeenCalled()
    expect(props.setOverlay).not.toHaveBeenCalled()
  })

  it("opens the conflict dialog when the name is taken", async () => {
    vi.mocked(rename).mockImplementationOnce(async (_from, _to, _refresh, { onConflict }) => {
      onConflict()
      return false
    })
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value: "b.txt" } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await waitFor(() => expect(props.setRenaming).toHaveBeenCalledWith(false))
    expect(props.setOverlay).toHaveBeenCalledWith({
      type: "conflict",
      oldPath: "/home/user/a.txt",
      newPath: "/home/user/b.txt"
    })
    expect(props.onSelect).not.toHaveBeenCalled()
  })

  it.each([
    ["unchanged", "a.txt"],
    ["empty", ""]
  ])("Enter with an %s name does not rename", async (_, value) => {
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await waitFor(() => expect(props.setRenaming).toHaveBeenCalledWith(false))
    expect(rename).not.toHaveBeenCalled()
    expect(props.setOverlay).not.toHaveBeenCalled()
  })

  it.each([".", "..", "a/b"])("refuses the illegal name %j", async (value) => {
    setup(file("a.txt"), renaming)
    fireEvent.change(input(), { target: { value } })
    fireEvent.keyDown(input(), { key: "Enter" })

    await Promise.resolve()
    expect(rename).not.toHaveBeenCalled()
    expect(props.setRenaming).not.toHaveBeenCalled()
  })

  it("Escape cancels", () => {
    setup(file("a.txt"), renaming)
    fireEvent.keyDown(input(), { key: "Escape" })
    expect(props.setRenaming).toHaveBeenCalledWith(false)
    expect(rename).not.toHaveBeenCalled()
  })

  it("blur cancels", () => {
    setup(file("a.txt"), renaming)
    fireEvent.blur(input())
    expect(props.setRenaming).toHaveBeenCalledWith(false)
  })

  it("double-clicking the input does not open the file", () => {
    setup(file("a.txt"), renaming)
    fireEvent.doubleClick(input())
    expect(props.openEntry).not.toHaveBeenCalled()
  })
})

describe("type exclusions", () => {
  function withExclusions(entry, typeExclusions) {
    props = rowProps(entry)
    return render(
      <SettingsProvider initialSettings={{ typeExclusions }}>
        <File {...props} />
      </SettingsProvider>
    )
  }

  it("hides files with an excluded extension", () => {
    const { container } = withExclusions(file("photo.png"), [".png"])
    expect(container.querySelector(".file")).toBeNull()
  })

  it("keeps files with other extensions", () => {
    const { container } = withExclusions(file("notes.txt"), [".png"])
    expect(container.querySelector(".file")).not.toBeNull()
  })

  it("never hides folders", () => {
    const { container } = withExclusions(dir("pics.png"), [".png"])
    expect(container.querySelector(".file")).not.toBeNull()
  })

  it("matches the file's extension case-insensitively", () => {
    const { container } = withExclusions(file("photo.PNG"), [".png"])
    expect(container.querySelector(".file")).toBeNull()
  })

  it("matches the excluded entry case-insensitively", () => {
    const { container } = withExclusions(file("photo.png"), [".PNG"])
    expect(container.querySelector(".file")).toBeNull()
  })
})

describe("memo", () => {
  const renders = () => vi.mocked(getFileIcon).mock.calls.length

  it("skips re-rendering when the props are unchanged", () => {
    const { rerender } = setup(file("a.txt"))
    const before = renders()
    rerender(row({ ...props }))
    expect(renders()).toBe(before)
  })

  it.each([
    ["isSelected", true],
    ["isCursor", true],
    ["isRenaming", true],
    ["typed", "a"]
  ])("re-renders when %s changes", (key, value) => {
    const { rerender } = setup(file("a.txt"))
    const before = renders()
    rerender(row({ ...props, [key]: value }))
    expect(renders()).toBeGreaterThan(before)
  })
})
