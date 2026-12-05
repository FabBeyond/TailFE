import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { stubOffsetParent } from "./helpers.js"
import Confirmation from "../src/renderer/src/components/Confirmation.jsx"
import { answerConfirmation, confirm } from "../src/renderer/src/utils/confirmation.js"
import { handleKeybinds } from "../src/renderer/src/utils/keybinds.js"

afterEach(() => act(() => answerConfirmation(false)))

describe("Confirmation", () => {
  it("renders nothing without an open dialog", () => {
    const { container } = render(<Confirmation />)
    expect(container.innerHTML).toBe("")
  })

  it("shows the dialog when confirm is called", () => {
    render(<Confirmation />)
    act(() => {
      confirm("Delete 3 item(s)?", { title: "Delete", confirmText: "Delete", cancelText: "Keep" })
    })
    expect(screen.getByText("Delete 3 item(s)?")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Keep" })).toBeTruthy()
    expect(screen.getAllByText("Delete")).toHaveLength(2) // title + button
  })

  it.each([
    ["Yes", true],
    ["Cancel", false]
  ])("clicking %s resolves with %s and closes", async (label, answer) => {
    const { container } = render(<Confirmation />)
    let promise
    act(() => {
      promise = confirm("Sure?")
    })

    fireEvent.click(screen.getByRole("button", { name: label }))
    await expect(promise).resolves.toBe(answer)
    expect(container.innerHTML).toBe("")
  })
})

describe("keyboard", () => {
  let restore
  beforeAll(() => (restore = stubOffsetParent()))
  afterAll(() => restore())

  function open() {
    render(<Confirmation />)
    let promise
    act(() => {
      promise = confirm("Delete 1 item(s)?", { confirmText: "Delete" })
    })
    return promise
  }

  // keydown as the window listener sees it: the target is whatever has focus
  function press(key, states = {}) {
    const event = { key, target: document.activeElement, preventDefault: vi.fn() }
    act(() => handleKeybinds(event, { insertMode: false, selectedFiles: [], ...states }))
    return event
  }

  const button = (name) => screen.getByRole("button", { name })

  it("focuses Cancel when it opens, so Enter cannot delete by accident", () => {
    open()
    expect(document.activeElement).toBe(button("Cancel"))
  })

  it("l moves to Delete and h back to Cancel", () => {
    open()
    press("l")
    expect(document.activeElement).toBe(button("Delete"))
    press("h")
    expect(document.activeElement).toBe(button("Cancel"))
  })

  it("j and k move focus too", () => {
    open()
    press("j")
    expect(document.activeElement).toBe(button("Delete"))
    press("k")
    expect(document.activeElement).toBe(button("Cancel"))
  })

  it("stops at the last button", () => {
    open()
    press("l")
    press("l")
    expect(document.activeElement).toBe(button("Delete"))
  })

  it("leaves Enter to the browser so it presses the focused button", () => {
    open()
    const event = press("Enter")
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it("Escape cancels", async () => {
    const promise = open()
    press("Escape")
    await expect(promise).resolves.toBe(false)
  })

  it("does not move the file selection behind it", () => {
    open()
    const moveSelection = vi.fn()
    press("j", { moveSelection })
    expect(moveSelection).not.toHaveBeenCalled()
  })

  it("wins over a context menu that is still open underneath", async () => {
    const promise = open()
    const setMenu = vi.fn()
    press("Escape", { menu: { x: 0, y: 0 }, setMenu })
    await expect(promise).resolves.toBe(false)
    expect(setMenu).not.toHaveBeenCalled()
  })
})
