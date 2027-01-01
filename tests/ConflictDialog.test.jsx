import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockApi } from "./helpers.js"
import { rename } from "../src/renderer/src/utils/fileActions.js"
import ConflictDialog from "../src/renderer/src/components/Modals/ConflictDialog.jsx"

let ui, tabs, api
vi.mock("../src/renderer/src/hooks/useUI.jsx", () => ({ useUI: () => ui }))
vi.mock("../src/renderer/src/hooks/useTabs.jsx", () => ({ useTabs: () => tabs }))
vi.mock("../src/renderer/src/utils/fileActions.js", () => ({ rename: vi.fn() }))

const OLD = "/home/user/a.txt"
const TAKEN = "/home/user/b.txt"
const UNIQUE = "/home/user/b (1).txt"

beforeEach(() => {
  api = mockApi({ getUniquePath: vi.fn(async () => UNIQUE) })
  vi.mocked(rename).mockReset().mockResolvedValue(true)
  ui = { overlay: { type: "conflict", oldPath: OLD, newPath: TAKEN }, setOverlay: vi.fn() }
  tabs = { refresh: vi.fn(), setSelectedFiles: vi.fn(), setCursor: vi.fn() }
})

const click = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })))

describe("ConflictDialog", () => {
  it.each([
    ["no overlay", null],
    ["another overlay", { type: "settings" }]
  ])("renders nothing with %s open", (_, overlay) => {
    ui.overlay = overlay
    const { container } = render(<ConflictDialog />)
    expect(container.innerHTML).toBe("")
  })

  it("names the file that already exists", () => {
    const { container } = render(<ConflictDialog />)
    expect(container.querySelector(".conflict-title").textContent).toContain('"b.txt"')
  })

  it("does nothing to the files until a button is clicked", () => {
    render(<ConflictDialog />)
    expect(rename).not.toHaveBeenCalled()
  })

  it("Replace forces the rename onto the taken path", async () => {
    render(<ConflictDialog />)
    await click("Replace")
    expect(rename).toHaveBeenCalledTimes(1)
    const [from, to, refresh, options] = vi.mocked(rename).mock.calls[0]
    expect([from, to, refresh]).toEqual([OLD, TAKEN, tabs.refresh])
    expect(options).toMatchObject({ force: true })
  })

  it("Keep both renames to a free path without forcing", async () => {
    render(<ConflictDialog />)
    await click("Keep both")
    expect(api.getUniquePath).toHaveBeenCalledWith(TAKEN)
    expect(rename).toHaveBeenCalledTimes(1)
    const [from, to, refresh, options] = vi.mocked(rename).mock.calls[0]
    expect([from, to, refresh]).toEqual([OLD, UNIQUE, tabs.refresh])
    expect(options?.force).toBeFalsy()
  })

  it.each([
    ["Replace", TAKEN],
    ["Keep both", UNIQUE]
  ])("%s closes the dialog and selects the renamed file", async (name, path) => {
    render(<ConflictDialog />)
    await click(name)
    await waitFor(() => expect(ui.setOverlay).toHaveBeenCalledWith(null))
    expect(tabs.setSelectedFiles).toHaveBeenCalledWith([path])
    expect(tabs.setCursor).toHaveBeenCalledWith(path)
  })

  it.each(["Replace", "Keep both"])(
    "%s keeps the selection when the rename fails",
    async (name) => {
      vi.mocked(rename).mockResolvedValue(false)
      render(<ConflictDialog />)
      await click(name)
      expect(rename).toHaveBeenCalled()
      expect(tabs.setSelectedFiles).not.toHaveBeenCalled()
      expect(tabs.setCursor).not.toHaveBeenCalled()
    }
  )

  it.each([
    ["Skip button", () => screen.getByRole("button", { name: /skip|cancel/i })],
    ["close button", () => document.querySelector(".close-button")],
    ["backdrop", () => document.querySelector(".properties-blocker")]
  ])("the %s closes it without renaming", (_, target) => {
    render(<ConflictDialog />)
    fireEvent.click(target())
    expect(ui.setOverlay).toHaveBeenCalledWith(null)
    expect(rename).not.toHaveBeenCalled()
  })

  it("clicking inside the modal does not close it", () => {
    const { container } = render(<ConflictDialog />)
    fireEvent.click(container.querySelector(".conflict-title"))
    expect(ui.setOverlay).not.toHaveBeenCalled()
  })
})
