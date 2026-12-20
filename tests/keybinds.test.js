import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { dir, file, mockApi, stubOffsetParent } from "./helpers.js"
import { handleKeybinds } from "../src/renderer/src/utils/keybinds.js"
import {
  answerConfirmation,
  confirm,
  getConfirmation
} from "../src/renderer/src/utils/confirmation.js"

let api
beforeEach(() => {
  api = mockApi()
  // the key sequence buffer lives in the module; a named key clears it
  press("Escape", { setSelectedFiles: vi.fn() })
})
afterEach(() => answerConfirmation(false))

function withDefaults(states) {
  const shared = { curMode: "normal", activeTab: "1", selectedFiles: [], cursor: null, ...states }
  shared.getTargets ??= () =>
    shared.selectedFiles.length ? shared.selectedFiles : shared.cursor ? [shared.cursor] : []
  return shared
}

// presses keys one after another against the same states; returns the events
function keys(list, states = {}) {
  const shared = withDefaults(states)
  return list.map((key) => {
    const event = { key, target: document.body, preventDefault: vi.fn() }
    handleKeybinds(event, shared)
    return event
  })
}

function press(key, states = {}, event = {}) {
  handleKeybinds(
    { key, target: document.body, preventDefault: vi.fn(), ...event },
    withDefaults(states)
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

describe.each(["Enter", "l"])("%s on an executable", (key) => {
  const states = () => ({
    navigate: vi.fn(),
    setCurMode: vi.fn(),
    selectedFiles: ["/home/run.sh"],
    getSelectedEntry: () => file("run.sh")
  })

  beforeEach(() => {
    api.openFile.mockResolvedValueOnce({
      needsConfirm: true,
      token: "t1",
      name: "run.sh",
      path: "/home/run.sh"
    })
  })

  it("shows the run confirmation", async () => {
    press(key, states())
    await vi.waitFor(() =>
      expect(getConfirmation()).toMatchObject({ title: 'Run "run.sh"?', confirmText: "Run" })
    )
    expect(api.openFile.mock.calls).toEqual([["/home/run.sh"]])
  })

  it("runs the file after Run", async () => {
    press(key, states())
    await vi.waitFor(() => expect(getConfirmation()).not.toBeNull())
    answerConfirmation(true)
    await vi.waitFor(() => expect(api.openFile).toHaveBeenLastCalledWith("/home/run.sh", "t1"))
  })

  it("does not run the file after Escape", async () => {
    press(key, states())
    await vi.waitFor(() => expect(getConfirmation()).not.toBeNull())
    press("Escape", states())
    await vi.waitFor(() => expect(getConfirmation()).toBeNull())
    expect(api.openFile).toHaveBeenCalledOnce()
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
  it("gg moves the cursor to the first item", () => {
    const moveCursor = vi.fn()
    keys(["g", "g"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("a single g waits for the next key", () => {
    const moveCursor = vi.fn()
    const [event] = keys(["g"], { moveCursor })
    expect(moveCursor).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it("G moves the cursor to the last item, with Shift pressed first", () => {
    const moveCursor = vi.fn()
    keys(["Shift", "G"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(Infinity)
  })

  it("Shift between two keys does not break a sequence", () => {
    const moveCursor = vi.fn()
    keys(["g", "Shift", "g"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("g followed by a key that ends no sequence runs that key", () => {
    const moveCursor = vi.fn()
    keys(["g", "j"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(1)
  })

  it("an unbound key is dropped and the next sequence still works", () => {
    const moveCursor = vi.fn()
    keys(["x", "g", "g"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(-Infinity)
  })

  it("the buffer clears after a match, so gggg runs gg twice", () => {
    const moveCursor = vi.fn()
    keys(["g", "g", "g", "g"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledTimes(2)
  })

  it("Escape cancels a pending g", () => {
    const moveCursor = vi.fn()
    keys(["g", "Escape", "g"], { moveCursor, setSelectedFiles: vi.fn() })
    expect(moveCursor).not.toHaveBeenCalled()
  })

  it("typed letters cannot spell a named key: F then 2 does not rename", () => {
    const setRenaming = vi.fn()
    keys(["F", "2"], { setRenaming, selectedFiles: ["/a"] })
    expect(setRenaming).not.toHaveBeenCalled()
  })

  it("E is not held back waiting for Enter or Escape", () => {
    const moveCursor = vi.fn()
    keys(["E", "j"], { moveCursor })
    expect(moveCursor).toHaveBeenCalledExactlyOnceWith(1)
  })

  it("prevents the default only for keys that ran something", () => {
    const [g1, g2] = keys(["g", "g"], { moveCursor: vi.fn() })
    expect(g1.preventDefault).not.toHaveBeenCalled()
    expect(g2.preventDefault).toHaveBeenCalled()
  })
})

describe("normal mode keys", () => {
  it("j and k move the cursor", () => {
    const moveCursor = vi.fn()
    keys(["j", "k"], { moveCursor })
    expect(moveCursor.mock.calls).toEqual([[1], [-1]])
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
    const [event] = keys(["Shift"], { moveCursor: vi.fn() })
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it.each([
    ["the first selected entry", { selectedFiles: ["/home/a.txt", "/home/b.txt"] }, "/home/a.txt"],
    ["the entry under the cursor", { cursor: "/home/c.txt" }, "/home/c.txt"]
  ])("gp opens properties for %s", (_, target, path) => {
    const setOverlay = vi.fn()
    keys(["g", "p"], { setOverlay, ...target })
    expect(setOverlay).toHaveBeenCalledWith({ type: "properties", path })
  })

  it("gp with nothing selected does not open properties", () => {
    const setOverlay = vi.fn()
    keys(["g", "p"], { setOverlay })
    expect(setOverlay).not.toHaveBeenCalled()
  })

  it.each([
    [["g", "s"], "settings"],
    [["?"], "keybinds"]
  ])("%j opens the %s overlay", (list, type) => {
    const setOverlay = vi.fn()
    keys(list, { setOverlay })
    expect(setOverlay).toHaveBeenCalledWith({ type })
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

  it("deletes the file under the cursor when nothing is selected", async () => {
    const states = ddStates({
      selectedFiles: [],
      cursor: "/home/c.txt",
      showDeleteConfirmation: false
    })
    keys(["d", "d"], states)
    await vi.waitFor(() => expect(states.refresh).toHaveBeenCalled())
    expect(api.deleteFile.mock.calls).toEqual([["/home/c.txt"]])
  })

  it("prefers the selection over the cursor", async () => {
    const states = ddStates({ cursor: "/home/c.txt", showDeleteConfirmation: false })
    keys(["d", "d"], states)
    await vi.waitFor(() => expect(states.refresh).toHaveBeenCalled())
    expect(api.deleteFile.mock.calls).toEqual([["/home/a.txt"], ["/home/b.txt"]])
  })
})

describe("cursor targets", () => {
  it("l opens the folder under the cursor when nothing is selected", () => {
    const navigate = vi.fn()
    keys(["l"], {
      navigate,
      setCurMode: vi.fn(),
      cursor: "/home/docs",
      getSelectedEntry: () => dir("docs")
    })
    expect(navigate).toHaveBeenCalledWith("1", "/home/docs")
  })

  it("Enter opens the folder under the cursor when nothing is selected", () => {
    const navigate = vi.fn()
    keys(["Enter"], { navigate, cursor: "/home/docs", getSelectedEntry: () => dir("docs") })
    expect(navigate).toHaveBeenCalledWith("1", "/home/docs")
  })

  it("Enter opens the file under the cursor when nothing is selected", async () => {
    keys(["Enter"], {
      navigate: vi.fn(),
      cursor: "/home/a.txt",
      getSelectedEntry: () => file("a.txt")
    })
    await vi.waitFor(() => expect(api.openFile).toHaveBeenCalledWith("/home/a.txt"))
  })

  it("F2 selects the file under the cursor and renames it", () => {
    const setRenaming = vi.fn()
    const setSelectedFiles = vi.fn()
    keys(["F2"], { setRenaming, setSelectedFiles, cursor: "/home/c.txt" })
    expect(setSelectedFiles).toHaveBeenCalledWith(["/home/c.txt"])
    expect(setRenaming).toHaveBeenCalledWith(true)
  })

  it("gc opens the context menu for the file under the cursor", () => {
    const row = document.createElement("div")
    row.className = "file"
    row.dataset.id = "/home/c.txt"
    document.body.append(row)
    const setMenu = vi.fn()
    keys(["g", "c"], { setMenu, cursor: "/home/c.txt", getSelectedEntry: () => file("c.txt") })
    row.remove()
    expect(setMenu).toHaveBeenCalledWith(expect.objectContaining({ target: "/home/c.txt" }))
  })

  it("y copies the file under the cursor when nothing is selected", () => {
    const clipboard = { current: [] }
    keys(["y"], { clipboard, cursor: "/home/c.txt" })
    expect(clipboard.current).toEqual(["/home/c.txt"])
  })

  it("y copies the selection over the cursor", () => {
    const clipboard = { current: [] }
    keys(["y"], { clipboard, cursor: "/home/c.txt", selectedFiles: ["/home/a.txt"] })
    expect(clipboard.current).toEqual(["/home/a.txt"])
  })

  it("y with neither cursor nor selection leaves the clipboard alone", () => {
    const clipboard = { current: ["/old"] }
    keys(["y"], { clipboard })
    expect(clipboard.current).toEqual(["/old"])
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
    moveCursor: vi.fn(),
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
    expect(states.moveCursor).not.toHaveBeenCalled()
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
    moveCursor: vi.fn(),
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
    expect(states.moveCursor).not.toHaveBeenCalled()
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

  it("an allowed normal-mode sequence still works", () => {
    const states = visual({ setOverlay: vi.fn() })
    keys(["g", "p"], states)
    expect(states.setOverlay).toHaveBeenCalledWith({ type: "properties", path: "/home/a.txt" })
  })

  it("a single g waits for the second one", () => {
    const states = visual({ setOverlay: vi.fn() })
    const [event] = keys(["g"], states)
    expect(states.setOverlay).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it("a lone modifier does not break a sequence", () => {
    const states = visual({ setOverlay: vi.fn() })
    keys(["g", "Shift", "p"], states)
    expect(states.setOverlay).toHaveBeenCalledWith({ type: "properties", path: "/home/a.txt" })
  })

  it.each([
    [["g", "g"], -Infinity],
    [["G"], Infinity]
  ])("%j extends the selection to the end of the list", (list, delta) => {
    const states = visual()
    keys(list, states)
    expect(states.expandSelection).toHaveBeenCalledWith(delta)
    expect(states.moveCursor).not.toHaveBeenCalled()
  })

  it.each([
    [["h"], "navigate"],
    [["l"], "navigate"],
    [["<"], "moveInHistory"],
    [["g", "t"], "addTab"],
    [["H"], "setActiveTab"],
    [["a"], "setRenaming"]
  ])("keys outside the allowlist are ignored: %j", (list, fn) => {
    const states = visual({
      [fn]: vi.fn(),
      getNeighbourID: () => "2",
      getPath: () => "/home",
      getSelectedEntry: () => dir("docs")
    })
    keys(list, states)
    expect(states[fn]).not.toHaveBeenCalled()
  })

  it("i does not switch to insert mode", () => {
    const states = visual()
    keys(["i"], states)
    expect(states.setCurMode).not.toHaveBeenCalled()
  })

  it("d deletes the selection right away and returns to normal mode", async () => {
    const states = visual({ refresh: vi.fn(), showDeleteConfirmation: false })
    keys(["d"], states)
    await vi.waitFor(() => expect(states.refresh).toHaveBeenCalled())
    expect(api.deleteFile.mock.calls).toEqual([["/home/a.txt"]])
    expect(states.setCurMode).toHaveBeenCalledWith("normal")
  })

  it("d with nothing to delete stays in visual mode", () => {
    const states = visual({ selectedFiles: [] })
    keys(["d"], states)
    expect(getConfirmation()).toBeNull()
    expect(states.setCurMode).not.toHaveBeenCalled()
  })

  it("normal-mode named keys still work", () => {
    const states = visual({ setRenaming: vi.fn() })
    keys(["F2"], states)
    expect(states.setRenaming).toHaveBeenCalledWith(true)
  })
})

describe("with an overlay open", () => {
  const MODALS = {
    properties: '<div class="modal properties-container">%s</div>',
    settings: '<div class="modal settings">%s</div>',
    searchresults:
      '<div class="modal properties-container"><div class="search-results">%s</div></div>',
    keybinds: '<div class="modal properties-container"><div class="keybinds-list">%s</div></div>'
  }
  const overlays = [
    ["context menu", { menu: { x: 0, y: 0 } }, "setMenu"],
    ["properties", { overlay: { type: "properties", path: "/home/a.txt" } }, "setOverlay"],
    ["settings", { overlay: { type: "settings" } }, "setOverlay"],
    ["search results", { overlay: { type: "searchresults" } }, "setOverlay"],
    ["keybindings overview", { overlay: { type: "keybinds" } }, "setOverlay"]
  ]
  const withOverlay = (open, overrides = {}) => ({
    menu: null,
    overlay: null,
    ...open,
    setMenu: vi.fn(),
    setOverlay: vi.fn(),
    moveCursor: vi.fn(),
    navigate: vi.fn(),
    setCurMode: vi.fn(),
    setKdbSearchLet: vi.fn(),
    ...overrides
  })

  let restoreOffsetParent
  beforeEach(() => (restoreOffsetParent = stubOffsetParent()))
  afterEach(() => {
    restoreOffsetParent()
    document.body.innerHTML = ""
  })

  function mount(html) {
    document.body.innerHTML = html.replace("%s", "<button>one</button><button>two</button>")
    const [first, second] = document.body.querySelectorAll("button")
    first.focus()
    return second
  }

  it.each(overlays)("Escape closes the %s", (_, open, setter) => {
    const states = withOverlay(open)
    keys(["Escape"], states)
    expect(states[setter]).toHaveBeenCalledWith(null)
  })

  it.each(overlays)("j does not move the cursor behind the %s", (_, open) => {
    const states = withOverlay(open)
    keys(["j"], states)
    expect(states.moveCursor).not.toHaveBeenCalled()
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

  it.each(Object.entries(MODALS))("j moves focus inside the %s modal", (type, html) => {
    const second = mount(html)
    keys(["j"], withOverlay({ overlay: { type } }))
    expect(document.activeElement).toBe(second)
  })

  it("j moves focus inside the context menu", () => {
    const second = mount('<div class="context-menu">%s</div>')
    keys(["j"], withOverlay({ menu: { x: 0, y: 0 } }))
    expect(document.activeElement).toBe(second)
  })

  it("typing in insert mode does not reach the search", () => {
    const states = withOverlay(
      { overlay: { type: "settings" } },
      { curMode: "insert", kbdSearchLet: "" }
    )
    keys(["a"], states)
    expect(states.setKdbSearchLet).not.toHaveBeenCalled()
  })

  it("closes only the context menu when it is open above a modal", () => {
    const states = withOverlay({ menu: { x: 0, y: 0 }, overlay: { type: "settings" } })
    keys(["Escape"], states)
    expect(states.setMenu).toHaveBeenCalledWith(null)
    expect(states.setOverlay).not.toHaveBeenCalled()
  })

  it("a g typed before it opened does not join a g typed after it closed", () => {
    const moveCursor = vi.fn()
    keys(["g"], { moveCursor })
    keys(["x"], withOverlay({ overlay: { type: "settings" } }))
    keys(["g"], { moveCursor })
    expect(moveCursor).not.toHaveBeenCalled()
  })
})

describe("with a confirmation open", () => {
  const states = (overrides = {}) => ({
    menu: null,
    overlay: null,
    setMenu: vi.fn(),
    setOverlay: vi.fn(),
    moveCursor: vi.fn(),
    ...overrides
  })

  let restoreOffsetParent
  beforeEach(() => (restoreOffsetParent = stubOffsetParent()))
  afterEach(() => {
    restoreOffsetParent()
    document.body.innerHTML = ""
  })

  it("Escape cancels it", async () => {
    const answer = confirm("Delete?")
    keys(["Escape"], states())
    await expect(answer).resolves.toBe(false)
    expect(getConfirmation()).toBeNull()
  })

  it("j does not move the cursor behind it", () => {
    confirm("Delete?")
    const s = states()
    keys(["j"], s)
    expect(s.moveCursor).not.toHaveBeenCalled()
  })

  it("j moves focus between its buttons with no modal open", () => {
    confirm("Delete?")
    document.body.innerHTML =
      '<div class="modal confirmation"><button>Yes</button><button>Cancel</button></div>'
    const [yes, cancel] = document.body.querySelectorAll("button")
    yes.focus()
    keys(["j"], states())
    expect(document.activeElement).toBe(cancel)
  })

  it.each([
    ["a modal", { overlay: { type: "settings" } }],
    ["the context menu", { menu: { x: 0, y: 0 } }]
  ])("Escape cancels only the confirmation, not %s below it", async (_, open) => {
    const answer = confirm("Delete?")
    const s = states(open)
    keys(["Escape"], s)
    await expect(answer).resolves.toBe(false)
    expect(s.setOverlay).not.toHaveBeenCalled()
    expect(s.setMenu).not.toHaveBeenCalled()
  })
})
