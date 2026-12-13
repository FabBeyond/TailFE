import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { dir, file, mockApi } from "./helpers.js"
import { handleKeybinds } from "../src/renderer/src/utils/keybinds.js"
import { answerConfirmation, getConfirmation } from "../src/renderer/src/utils/confirmation.js"

let api
beforeEach(() => {
  api = mockApi()
  // the key sequence buffer lives in the module; a named key clears it
  press("Escape", { setSelectedFiles: vi.fn() })
})
afterEach(() => answerConfirmation(false))

// presses keys one after another against the same states; returns the events
function keys(list, states = {}) {
  const shared = { curMode: "normal", activeTab: "1", selectedFiles: [], ...states }
  return list.map((key) => {
    const event = { key, target: document.body, preventDefault: vi.fn() }
    handleKeybinds(event, shared)
    return event
  })
}

function press(key, states = {}, event = {}) {
  handleKeybinds(
    { key, target: document.body, preventDefault: vi.fn(), ...event },
    { curMode: "normal", activeTab: "1", selectedFiles: [], ...states }
  )
}

describe("Enter in normal mode", () => {
  it("does nothing with no selection", () => {
    const navigate = vi.fn()
    press("Enter", { navigate, getSelectedEntry: () => undefined })
    expect(navigate).not.toHaveBeenCalled()
    expect(api.openFile).not.toHaveBeenCalled()
  })

  it("navigates into a selected folder", () => {
    const navigate = vi.fn()
    press("Enter", {
      navigate,
      selectedFiles: ["/home/docs"],
      getSelectedEntry: () => dir("docs")
    })
    expect(navigate).toHaveBeenCalledWith("1", "/home/docs")
    expect(api.openFile).not.toHaveBeenCalled()
  })

  it("opens a selected file", async () => {
    const navigate = vi.fn()
    press("Enter", {
      navigate,
      selectedFiles: ["/home/a.txt"],
      getSelectedEntry: () => file("a.txt")
    })
    await vi.waitFor(() => expect(api.openFile).toHaveBeenCalledWith("/home/a.txt"))
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe("zoom keys", () => {
  it.each([
    [".", 22],
    [",", 18]
  ])("%s changes mainZoom", (key, expected) => {
    const updateSetting = vi.fn()
    press(key, { updateSetting })

    expect(updateSetting).toHaveBeenCalledTimes(1)
    const [name, updater] = updateSetting.mock.calls[0]
    expect(name).toBe("mainZoom")
    expect(updater(20)).toBe(expected)
  })
})

describe("ignored keypresses", () => {
  it.each(["INPUT", "TEXTAREA"])("ignores keys typed into a %s", (tagName) => {
    const updateSetting = vi.fn()
    press(".", { updateSetting }, { target: { tagName } })
    expect(updateSetting).not.toHaveBeenCalled()
  })

  it.each(["ctrlKey", "altKey", "metaKey"])("ignores keys held with %s", (modifier) => {
    const updateSetting = vi.fn()
    press(".", { updateSetting }, { [modifier]: true })
    expect(updateSetting).not.toHaveBeenCalled()
  })
})

describe("key sequences", () => {
  it("gg selects the first item", () => {
    const moveSelection = vi.fn()
    keys(["g", "g"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("a single g waits for the next key", () => {
    const moveSelection = vi.fn()
    const [event] = keys(["g"], { moveSelection })
    expect(moveSelection).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it("G selects the last item, with Shift pressed first", () => {
    const moveSelection = vi.fn()
    keys(["Shift", "G"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(Infinity)
  })

  it("Shift between two keys does not break a sequence", () => {
    const moveSelection = vi.fn()
    keys(["g", "Shift", "g"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("g followed by a key that ends no sequence runs that key", () => {
    const moveSelection = vi.fn()
    keys(["g", "j"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(1)
  })

  it("an unbound key is dropped and the next sequence still works", () => {
    const moveSelection = vi.fn()
    keys(["x", "g", "g"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("the buffer clears after a match, so gggg runs gg twice", () => {
    const moveSelection = vi.fn()
    keys(["g", "g", "g", "g"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledTimes(2)
  })

  it("Escape cancels a pending g", () => {
    const moveSelection = vi.fn()
    keys(["g", "Escape", "g"], { moveSelection, setSelectedFiles: vi.fn() })
    expect(moveSelection).not.toHaveBeenCalled()
  })

  it("typed letters cannot spell a named key: F then 2 does not rename", () => {
    const setRenaming = vi.fn()
    keys(["F", "2"], { setRenaming, selectedFiles: ["/a"] })
    expect(setRenaming).not.toHaveBeenCalled()
  })

  it("E is not held back waiting for Enter or Escape", () => {
    const moveSelection = vi.fn()
    keys(["E", "j"], { moveSelection })
    expect(moveSelection).toHaveBeenCalledExactlyOnceWith(1)
  })

  it("prevents the default only for keys that ran something", () => {
    const [g1, g2] = keys(["g", "g"], { moveSelection: vi.fn() })
    expect(g1.preventDefault).not.toHaveBeenCalled()
    expect(g2.preventDefault).toHaveBeenCalled()
  })
})

describe("normal mode keys", () => {
  it("j and k move the selection", () => {
    const moveSelection = vi.fn()
    keys(["j", "k"], { moveSelection })
    expect(moveSelection.mock.calls).toEqual([[1], [-1]])
  })

  it.each([
    ["<", -1],
    [">", 1]
  ])("%s moves in history", (key, delta) => {
    const moveInHistory = vi.fn()
    keys([key], { moveInHistory })
    expect(moveInHistory).toHaveBeenCalledWith("1", delta)
  })

  it("i enters insert mode and I edits the path", () => {
    const setCurMode = vi.fn()
    const setPathWriting = vi.fn()
    keys(["i", "I"], { setCurMode, setPathWriting })
    expect(setCurMode).toHaveBeenCalledWith("insert")
    expect(setPathWriting).toHaveBeenCalledWith(true)
  })

  it("Escape clears the selection", () => {
    const setSelectedFiles = vi.fn()
    keys(["Escape"], { setSelectedFiles, selectedFiles: ["/a"] })
    expect(setSelectedFiles).toHaveBeenCalledWith([])
  })

  it.each([
    [["/a"], true],
    [[], false],
    [["/a", "/b"], false]
  ])("F2 with selection %j renames: %s", (selectedFiles, renames) => {
    const setRenaming = vi.fn()
    keys(["F2"], { setRenaming, selectedFiles })
    expect(setRenaming.mock.calls.length > 0).toBe(renames)
  })

  it("a lone modifier does nothing", () => {
    const [event] = keys(["Shift"], { moveSelection: vi.fn() })
    expect(event.preventDefault).not.toHaveBeenCalled()
  })
})

describe("tab keys", () => {
  const tabStates = (overrides = {}) => ({
    tabs: [{ id: "1" }, { id: "2" }],
    addTab: vi.fn(),
    setActiveTab: vi.fn(),
    removeTab: vi.fn(),
    getNeighbourID: vi.fn((id, delta) => (delta === -1 ? "0" : "2")),
    ...overrides
  })

  it("gt opens a new tab", () => {
    const states = tabStates()
    keys(["g", "t"], states)
    expect(states.addTab).toHaveBeenCalled()
  })

  it("gT closes the tab and activates the one on the left", () => {
    const states = tabStates()
    keys(["g", "Shift", "T"], states)
    expect(states.setActiveTab).toHaveBeenCalledWith("0")
    expect(states.removeTab).toHaveBeenCalledWith("1")
  })

  it("gT falls back to the tab on the right", () => {
    const states = tabStates({ getNeighbourID: vi.fn((id, delta) => (delta === -1 ? null : "2")) })
    keys(["g", "T"], states)
    expect(states.setActiveTab).toHaveBeenCalledWith("2")
  })

  // the context menu refuses this too (ContextMenu "Close Tab")
  it("gT does not close the last tab", () => {
    const states = tabStates({ tabs: [{ id: "1" }], getNeighbourID: vi.fn(() => null) })
    keys(["g", "T"], states)
    expect(states.removeTab).not.toHaveBeenCalled()
    expect(states.setActiveTab).not.toHaveBeenCalled()
  })
})

describe("dd", () => {
  const ddStates = (overrides = {}) => ({
    selectedFiles: ["/home/a.txt", "/home/b.txt"],
    refresh: vi.fn(),
    showDeleteConfirmation: true,
    ...overrides
  })

  it("does nothing without a selection", () => {
    keys(["d", "d"], ddStates({ selectedFiles: [] }))
    expect(getConfirmation()).toBeNull()
    expect(api.deleteFile).not.toHaveBeenCalled()
  })

  it("asks first, then deletes every selected file and refreshes", async () => {
    const states = ddStates()
    keys(["d", "d"], states)
    expect(getConfirmation()).not.toBeNull()
    expect(api.deleteFile).not.toHaveBeenCalled()

    answerConfirmation(true)
    await vi.waitFor(() => expect(states.refresh).toHaveBeenCalled())
    expect(api.deleteFile.mock.calls).toEqual([["/home/a.txt"], ["/home/b.txt"]])
  })

  it("deletes nothing when the confirmation is cancelled", async () => {
    keys(["d", "d"], ddStates())
    answerConfirmation(false)
    await Promise.resolve()
    expect(api.deleteFile).not.toHaveBeenCalled()
  })

  it("skips the confirmation when the setting is off", async () => {
    const states = ddStates({ showDeleteConfirmation: false })
    keys(["d", "d"], states)
    expect(getConfirmation()).toBeNull()
    await vi.waitFor(() => expect(states.refresh).toHaveBeenCalled())
    expect(api.deleteFile).toHaveBeenCalledTimes(2)
  })

  it("a single d does nothing", () => {
    keys(["d"], ddStates())
    expect(getConfirmation()).toBeNull()
  })
})

describe("insert mode", () => {
  const insert = (overrides = {}) => ({
    curMode: "insert",
    kbdSearchLet: "",
    setKdbSearchLet: vi.fn(),
    setCurMode: vi.fn(),
    navigate: vi.fn(),
    getPath: () => "/home/user",
    moveSelection: vi.fn(),
    ...overrides
  })

  it("adds typed characters to the search", () => {
    const states = insert({ kbdSearchLet: "do" })
    keys(["c"], states)
    expect(states.setKdbSearchLet).toHaveBeenCalledWith("doc")
  })

  it("types normal-mode keys instead of running them", () => {
    const states = insert()
    keys(["j"], states)
    expect(states.moveSelection).not.toHaveBeenCalled()
    expect(states.setKdbSearchLet).toHaveBeenCalledWith("j")
  })

  it("ignores named keys it has no binding for", () => {
    const states = insert()
    keys(["Shift", "F2"], states)
    expect(states.setKdbSearchLet).not.toHaveBeenCalled()
  })

  it("Backspace removes the last character", () => {
    const states = insert({ kbdSearchLet: "docs" })
    keys(["Backspace"], states)
    expect(states.setKdbSearchLet).toHaveBeenCalledWith("doc")
  })

  it("Escape leaves insert mode and clears the search", () => {
    const states = insert({ kbdSearchLet: "docs" })
    keys(["Escape"], states)
    expect(states.setCurMode).toHaveBeenCalledWith("normal")
    expect(states.setKdbSearchLet).toHaveBeenCalledWith("")
  })

  it("Enter with nothing typed does nothing", () => {
    const states = insert()
    keys(["Enter"], states)
    expect(states.navigate).not.toHaveBeenCalled()
  })

  it("Enter opens the typed folder and leaves insert mode", () => {
    const states = insert({ kbdSearchLet: "docs" })
    keys(["Enter"], states)
    expect(states.navigate).toHaveBeenCalledWith("1", "/home/user/docs")
    expect(states.setCurMode).toHaveBeenCalledWith("normal")
    expect(states.setKdbSearchLet).toHaveBeenCalledWith("")
  })

  it("Enter after dots goes up one folder per dot and stays in insert mode", () => {
    const states = insert({ kbdSearchLet: ".." })
    keys(["Enter"], states)
    expect(states.navigate).toHaveBeenCalledWith("1", "/")
    expect(states.setCurMode).not.toHaveBeenCalled()
  })

  it("a name starting with a dot opens that folder", () => {
    const states = insert({ kbdSearchLet: ".config" })
    keys(["Enter"], states)
    expect(states.navigate).toHaveBeenCalledWith("1", "/home/user/.config")
  })
})

describe("visual mode", () => {
  const visual = (overrides = {}) => ({
    curMode: "visual",
    setCurMode: vi.fn(),
    expandSelection: vi.fn(),
    moveSelection: vi.fn(),
    setSelectedFiles: vi.fn(),
    selectedFiles: ["/home/a.txt"],
    ...overrides
  })

  it("v in normal mode resets the visual anchor and enters visual mode", () => {
    const setCurMode = vi.fn()
    const resetVisual = vi.fn()
    keys(["v"], { setCurMode, resetVisual })
    expect(resetVisual).toHaveBeenCalledTimes(1)
    expect(setCurMode).toHaveBeenCalledWith("visual")
  })

  it("v in visual mode does not reset the anchor", () => {
    const states = visual({ resetVisual: vi.fn() })
    keys(["v"], states)
    expect(states.resetVisual).not.toHaveBeenCalled()
  })

  it.each([
    ["j", 1],
    ["k", -1]
  ])("%s extends the selection instead of moving it", (key, delta) => {
    const states = visual()
    keys([key], states)
    expect(states.expandSelection).toHaveBeenCalledWith(delta)
    expect(states.moveSelection).not.toHaveBeenCalled()
  })

  it("v leaves visual mode", () => {
    const states = visual()
    keys(["v"], states)
    expect(states.setCurMode).toHaveBeenCalledWith("normal")
  })

  it("Escape leaves visual mode and keeps the selection", () => {
    const states = visual()
    keys(["Escape"], states)
    expect(states.setCurMode).toHaveBeenCalledWith("normal")
    expect(states.setSelectedFiles).not.toHaveBeenCalled()
  })

  it("runs each key only once", () => {
    const states = visual()
    keys(["j"], states)
    expect(states.expandSelection).toHaveBeenCalledTimes(1)
  })

  it.each([
    [["g", "g"], -Infinity],
    [["G"], Infinity]
  ])("normal-mode sequence %j still works", (list, delta) => {
    const states = visual()
    keys(list, states)
    expect(states.moveSelection).toHaveBeenCalledWith(delta)
  })

  it("a single g waits for the second one", () => {
    const states = visual()
    keys(["g"], states)
    expect(states.moveSelection).not.toHaveBeenCalled()
  })

  it("a lone modifier does not break a sequence", () => {
    const states = visual()
    keys(["g", "Shift", "g"], states)
    expect(states.moveSelection).toHaveBeenCalledWith(-Infinity)
  })

  it("normal-mode named keys still work", () => {
    const states = visual({ setRenaming: vi.fn() })
    keys(["F2"], states)
    expect(states.setRenaming).toHaveBeenCalledWith(true)
  })
})

describe("with an overlay open", () => {
  const overlays = [
    ["context menu", { menu: { x: 0, y: 0 } }, "setMenu", null],
    ["properties", { propertiesShown: true }, "setPropertiesShown", false],
    ["settings", { settingsOpen: true }, "setSettingsOpen", false]
  ]
  const withOverlay = (open, overrides = {}) => ({
    ...open,
    setMenu: vi.fn(),
    setPropertiesShown: vi.fn(),
    setSettingsOpen: vi.fn(),
    moveSelection: vi.fn(),
    navigate: vi.fn(),
    setCurMode: vi.fn(),
    setKdbSearchLet: vi.fn(),
    ...overrides
  })

  it.each(overlays)("Escape closes the %s", (_, open, setter, closedValue) => {
    const states = withOverlay(open)
    keys(["Escape"], states)
    expect(states[setter]).toHaveBeenCalledWith(closedValue)
  })

  it.each(overlays)("j does not move the file selection behind the %s", (_, open) => {
    const states = withOverlay(open)
    keys(["j"], states)
    expect(states.moveSelection).not.toHaveBeenCalled()
  })

  it.each(overlays)("Enter is left to the browser with the %s open", (_, open) => {
    const states = withOverlay(open, {
      selectedFiles: ["/home/docs"],
      getSelectedEntry: () => dir("docs")
    })
    const [event] = keys(["Enter"], states)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(states.navigate).not.toHaveBeenCalled()
  })

  it("typing in insert mode does not reach the search", () => {
    const states = withOverlay({ settingsOpen: true }, { curMode: "insert", kbdSearchLet: "" })
    keys(["a"], states)
    expect(states.setKdbSearchLet).not.toHaveBeenCalled()
  })

  it("closes only the topmost overlay", () => {
    const states = withOverlay({ menu: { x: 0, y: 0 }, settingsOpen: true })
    keys(["Escape"], states)
    expect(states.setMenu).toHaveBeenCalledWith(null)
    expect(states.setSettingsOpen).not.toHaveBeenCalled()
  })

  it("a g typed before it opened does not join a g typed after it closed", () => {
    const moveSelection = vi.fn()
    keys(["g"], { moveSelection })
    keys(["x"], withOverlay({ settingsOpen: true }))
    keys(["g"], { moveSelection })
    expect(moveSelection).not.toHaveBeenCalled()
  })
})
