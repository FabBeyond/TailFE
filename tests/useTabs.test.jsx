import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { deferred, dir, file, mockApi } from "./helpers.js"
import { showToast } from "../src/renderer/src/utils/toast.js"
import { TabsProvider, useTabs } from "../src/renderer/src/hooks/useTabs.jsx"

vi.mock("../src/renderer/src/utils/toast.js", async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn()
}))

let tree
function readDir(path) {
  return tree[path] ?? { error: "ENOENT" }
}
function exists(path) {
  const paths = Object.entries(tree).flatMap(([parent, files]) =>
    files.map((f) => (parent === "/" ? `/${f.name}` : `${parent}/${f.name}`))
  )
  return path === "/" || paths.includes(path) ? true : { error: "ENOENT" }
}

beforeEach(() => {
  tree = {
    "/": [dir("home"), file("a.txt")],
    "/home": [dir("user")],
    "/home/user": [file("notes.md"), file("todo.md")]
  }
  mockApi({
    readDir: vi.fn(async (path) => readDir(path)),
    exists: vi.fn(async (path) => exists(path))
  })
  vi.mocked(showToast).mockClear()
})

async function setup() {
  const hook = renderHook(useTabs, { wrapper: TabsProvider })
  await waitFor(() => expect(hook.result.current.getFiles("1")).toEqual(tree["/"]))
  return hook.result
}
const tab = (result, id = "1") => result.current.getTab(id)

describe("initial state", () => {
  it("loads / into the first tab", async () => {
    const result = await setup()
    expect(result.current.tabs).toHaveLength(1)
    expect(tab(result)).toMatchObject({ path: "/", history: ["/"], historyIndex: 0 })
    expect(result.current.activeTab).toBe("1")
  })
})

describe("navigate", () => {
  it("loads the folder, pushes history and clears the selection", async () => {
    const result = await setup()
    act(() => result.current.setSelectedFiles(["/a.txt"]))

    let ok
    await act(async () => (ok = await result.current.navigate("1", "/home")))

    expect(ok).toBe(true)
    expect(tab(result)).toMatchObject({ path: "/home", history: ["/", "/home"], historyIndex: 1 })
    expect(tab(result).files).toEqual(tree["/home"])
    expect(result.current.selectedFiles).toEqual([])
  })

  it("normalizes trailing slashes", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home/user/"))
    expect(tab(result).path).toBe("/home/user")
  })

  it("does not add a history entry for the current folder", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home"))
    await act(() => result.current.navigate("1", "/home/"))
    expect(tab(result).history).toEqual(["/", "/home"])
  })

  it("drops forward history when navigating after going back", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home"))
    await act(() => result.current.navigate("1", "/home/user"))
    await act(() => result.current.moveInHistory("1", -2))
    await act(() => result.current.navigate("1", "/home"))
    expect(tab(result)).toMatchObject({ history: ["/", "/home"], historyIndex: 1 })
  })

  it("returns false, toasts and keeps the tab and selection on error", async () => {
    const result = await setup()
    act(() => result.current.setSelectedFiles(["/a.txt"]))

    let ok
    await act(async () => (ok = await result.current.navigate("1", "/nope")))

    expect(ok).toBe(false)
    expect(tab(result)).toMatchObject({ path: "/", history: ["/"] })
    expect(result.current.selectedFiles).toEqual(["/a.txt"])
    expect(showToast).toHaveBeenCalledWith(
      "Can't open folder",
      `"/nope" - The file or folder doesn't exist`,
      "error"
    )
  })

  it("ignores a slower earlier load", async () => {
    const result = await setup()
    const slow = deferred()
    window.api.readDir.mockImplementation(async (path) =>
      path === "/home" ? slow.promise : readDir(path)
    )

    let first
    await act(async () => {
      first = result.current.navigate("1", "/home")
      await result.current.navigate("1", "/home/user")
    })
    await act(async () => {
      slow.resolve(tree["/home"])
      expect(await first).toBe(false)
    })

    expect(tab(result)).toMatchObject({ path: "/home/user", history: ["/", "/home/user"] })
  })
})

describe("history", () => {
  it("moves back and forward and reports what is possible", async () => {
    const result = await setup()
    expect(result.current.canMoveHistory("1")).toEqual({ backwards: false, forwards: false })

    await act(() => result.current.navigate("1", "/home"))
    await act(() => result.current.navigate("1", "/home/user"))
    await act(() => result.current.moveInHistory("1", -1))

    expect(tab(result)).toMatchObject({ path: "/home", historyIndex: 1 })
    expect(result.current.canMoveHistory("1")).toEqual({ backwards: true, forwards: true })

    await act(() => result.current.moveInHistory("1", 1))
    expect(tab(result)).toMatchObject({ path: "/home/user", historyIndex: 2 })
  })

  it("clears the selection and the cursor", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home"))
    act(() => {
      result.current.setSelectedFiles(["/home/user"])
      result.current.setCursor("/home/user")
    })
    await act(() => result.current.moveInHistory("1", -1))
    expect(result.current.selectedFiles).toEqual([])
    expect(result.current.cursor).toBeNull()
  })

  it("ignores steps outside the history", async () => {
    const result = await setup()
    window.api.readDir.mockClear()
    await act(() => result.current.moveInHistory("1", -1))
    await act(() => result.current.moveInHistory("1", 1))
    expect(window.api.readDir).not.toHaveBeenCalled()
  })
})

describe("tabs", () => {
  it("adds, finds neighbours and removes tabs", async () => {
    const result = await setup()
    act(() => result.current.addTab("/home"))
    const id = result.current.tabs[1].id

    await waitFor(() => expect(result.current.getFiles(id)).toEqual(tree["/home"]))
    expect(result.current.getPath(id)).toBe("/home")
    expect(result.current.getNeighbourID("1", 1)).toBe(id)
    expect(result.current.getNeighbourID("1", -1)).toBeNull()
    expect(result.current.getNeighbourID(id, -1)).toBe("1")

    act(() => result.current.removeTab(id))
    expect(result.current.tabs.map((t) => t.id)).toEqual(["1"])
  })

  it("addTab defaults to /", async () => {
    const result = await setup()
    act(() => result.current.addTab())
    expect(result.current.tabs[1]).toMatchObject({ path: "/", history: ["/"] })
  })

  it("setActiveTab clears the selection", async () => {
    const result = await setup()
    act(() => result.current.addTab())
    act(() => result.current.setSelectedFiles(["/a.txt"]))
    act(() => result.current.setActiveTab(result.current.tabs[1].id))
    expect(result.current.activeTab).toBe(result.current.tabs[1].id)
    expect(result.current.selectedFiles).toEqual([])
  })
})

describe("openEntry", () => {
  it("navigates into folders", async () => {
    const result = await setup()
    await act(() => result.current.openEntry("/home"))
    expect(tab(result).path).toBe("/home")
    expect(window.api.openFile).not.toHaveBeenCalled()
  })

  it("opens files without navigating", async () => {
    const result = await setup()
    await act(() => result.current.openEntry("/a.txt"))
    expect(window.api.openFile).toHaveBeenCalledWith("/a.txt")
    expect(tab(result).path).toBe("/")
  })

  it("does nothing for a path that is not in the tab", async () => {
    const result = await setup()
    await act(() => result.current.openEntry("/missing"))
    expect(window.api.openFile).not.toHaveBeenCalled()
    expect(tab(result).history).toEqual(["/"])
  })
})

describe("closeTab", () => {
  it("activates the left neighbour and removes the tab", async () => {
    const result = await setup()
    act(() => result.current.addTab())
    act(() => result.current.addTab())
    const [, middle, last] = result.current.tabs.map((t) => t.id)

    act(() => result.current.closeTab(middle))
    expect(result.current.activeTab).toBe("1")
    expect(result.current.tabs.map((t) => t.id)).toEqual(["1", last])
  })

  it("falls back to the right neighbour", async () => {
    const result = await setup()
    act(() => result.current.addTab())
    const right = result.current.tabs[1].id

    act(() => result.current.closeTab("1"))
    expect(result.current.activeTab).toBe(right)
    expect(result.current.tabs.map((t) => t.id)).toEqual([right])
  })

  it("refuses to close the last tab and toasts", async () => {
    const result = await setup()
    act(() => result.current.closeTab("1"))
    expect(result.current.tabs.map((t) => t.id)).toEqual(["1"])
    expect(vi.mocked(showToast).mock.calls[0][2]).toBe("error")
  })
})

describe("cursor and visual selection", () => {
  const ids = ["/a", "/b", "/c", "/d", "/e"]
  let list

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    list = document.createElement("div")
    list.className = "file-list"
    for (const id of ids) {
      const el = document.createElement("div")
      el.className = "file"
      el.dataset.id = id
      list.append(el)
    }
    document.body.append(list)
  })
  afterEach(() => list.remove())

  async function startAt(id) {
    const result = await setup()
    act(() => result.current.setCursor(id))
    act(() => result.current.resetVisual())
    return result
  }
  const move = (result, ...deltas) => deltas.forEach((d) => act(() => result.current.moveCursor(d)))
  const expand = (result, ...deltas) =>
    deltas.forEach((d) => act(() => result.current.expandSelection(d)))

  describe("moveCursor", () => {
    it("moves the cursor without selecting anything", async () => {
      const result = await startAt("/b")
      move(result, 1)
      expect(result.current.cursor).toBe("/c")
      expect(result.current.selectedFiles).toEqual([])
    })

    it("leaves an existing selection alone", async () => {
      const result = await startAt("/b")
      act(() => result.current.setSelectedFiles(["/a"]))
      move(result, 1, 1)
      expect(result.current.cursor).toBe("/d")
      expect(result.current.selectedFiles).toEqual(["/a"])
    })

    it("starts from the last selected file when there is no cursor", async () => {
      const result = await setup()
      act(() => result.current.setSelectedFiles(["/a", "/c"]))
      move(result, 1)
      expect(result.current.cursor).toBe("/d")
    })

    it("starts at the top when there is neither cursor nor selection", async () => {
      const result = await setup()
      move(result, 1)
      expect(result.current.cursor).toBe("/a")
    })

    it.each([
      [-Infinity, "/a"],
      [Infinity, "/e"],
      [-10, "/a"],
      [10, "/e"]
    ])("clamps a move of %s to %s", async (delta, expected) => {
      const result = await startAt("/c")
      move(result, delta)
      expect(result.current.cursor).toBe(expected)
    })

    it("scrolls the new cursor row into view", async () => {
      const result = await startAt("/a")
      move(result, 1)
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" })
    })
  })

  describe("expandSelection", () => {
    it("extends one row per press downwards", async () => {
      const result = await startAt("/b")
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual(["/b", "/c"])
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual(["/b", "/c", "/d"])
    })

    it("extends upwards from the anchor", async () => {
      const result = await startAt("/d")
      expand(result, -1, -1)
      expect(result.current.selectedFiles).toEqual(["/b", "/c", "/d"])
    })

    it("shrinks back across the anchor", async () => {
      const result = await startAt("/c")
      expand(result, 1, -1, -1)
      expect(result.current.selectedFiles).toEqual(["/b", "/c"])
    })

    it("moves the cursor with the free end of the selection", async () => {
      const result = await startAt("/b")
      expand(result, 1, 1)
      expect(result.current.cursor).toBe("/d")
      expand(result, -1, -1, -1)
      expect(result.current.cursor).toBe("/a")
    })

    it("clamps at the top so one press reverses direction", async () => {
      const result = await startAt("/b")
      expand(result, -1, -1, -1)
      expect(result.current.selectedFiles).toEqual(["/a", "/b"])
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual(["/b"])
    })

    it("clamps at the bottom so one press reverses direction", async () => {
      const result = await startAt("/d")
      expand(result, 1, 1, 1)
      expect(result.current.selectedFiles).toEqual(["/d", "/e"])
      expand(result, -1)
      expect(result.current.selectedFiles).toEqual(["/d"])
    })

    it("resetVisual anchors at the current cursor again", async () => {
      const result = await startAt("/a")
      expand(result, 1)
      act(() => result.current.setCursor("/d"))
      act(() => result.current.resetVisual())
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual(["/d", "/e"])
    })

    it("anchors at the last selected file when there is no cursor", async () => {
      const result = await setup()
      act(() => result.current.setSelectedFiles(["/b"]))
      act(() => result.current.resetVisual())
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual(["/b", "/c"])
      expect(result.current.cursor).toBe("/c")
    })

    it("does nothing when the cursor is not in the list", async () => {
      const result = await startAt("/missing")
      expand(result, 1)
      expect(result.current.selectedFiles).toEqual([])
      expect(result.current.cursor).toBe("/missing")
    })

    it("scrolls the cursor row into view", async () => {
      const result = await startAt("/a")
      expand(result, 1)
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" })
    })
  })

  describe("resetting the cursor", () => {
    it("navigate clears the cursor", async () => {
      const result = await startAt("/b")
      await act(() => result.current.navigate("1", "/home"))
      expect(result.current.cursor).toBeNull()
    })

    it("a failed navigate keeps the cursor", async () => {
      const result = await startAt("/b")
      await act(() => result.current.navigate("1", "/nope"))
      expect(result.current.cursor).toBe("/b")
    })

    it("setActiveTab clears the cursor", async () => {
      const result = await startAt("/b")
      act(() => result.current.addTab())
      act(() => result.current.setActiveTab(result.current.tabs[1].id))
      expect(result.current.cursor).toBeNull()
    })
  })

  describe("getTargets", () => {
    it("returns the selection when there is one", async () => {
      const result = await startAt("/b")
      act(() => result.current.setSelectedFiles(["/c", "/d"]))
      expect(result.current.getTargets()).toEqual(["/c", "/d"])
    })

    it("falls back to the cursor", async () => {
      const result = await startAt("/b")
      expect(result.current.getTargets()).toEqual(["/b"])
    })

    it("is empty with neither", async () => {
      const result = await setup()
      expect(result.current.getTargets()).toEqual([])
    })
  })
})

describe("getSelectedEntry", () => {
  it("finds the file entry for a full path", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home/user"))
    expect(result.current.getSelectedEntry("1", "/home/user/notes.md")).toEqual(file("notes.md"))
    expect(result.current.getSelectedEntry("1", "/home/user/missing")).toBeUndefined()
  })
})

describe("refresh", () => {
  it("reloads files and bumps treeVersion", async () => {
    const result = await setup()
    const version = result.current.treeVersion
    tree["/"] = [...tree["/"], file("b.txt")]

    await act(async () => result.current.refresh())
    await waitFor(() => expect(result.current.getFiles("1")).toEqual(tree["/"]))
    expect(result.current.treeVersion).toBe(version + 1)
  })

  it("climbs to the nearest existing parent and replaces the history entry", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home"))
    await act(() => result.current.navigate("1", "/home/user"))
    delete tree["/home/user"]

    await act(async () => result.current.refresh())
    await waitFor(() => expect(tab(result).path).toBe("/home"))
    expect(tab(result)).toMatchObject({ history: ["/", "/home"], historyIndex: 1 })
    expect(showToast).toHaveBeenCalledWith(
      "Folder no longer exists",
      `"/home/user" - The file or folder doesn't exist`,
      "error"
    )
  })

  it("drops selected files that no longer exist", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home/user"))
    act(() => result.current.setSelectedFiles(["/home/user/notes.md", "/home/user/todo.md"]))
    tree["/home/user"] = [file("todo.md")]

    await act(async () => result.current.refresh())
    await waitFor(() => expect(result.current.selectedFiles).toEqual(["/home/user/todo.md"]))
  })

  it("does not leave the cursor on a file that no longer exists", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home/user"))
    act(() => result.current.setCursor("/home/user/notes.md"))
    tree["/home/user"] = [file("todo.md")]

    await act(async () => result.current.refresh())
    await waitFor(() => expect(result.current.getFiles("1")).toEqual(tree["/home/user"]))
    expect(result.current.cursor).not.toBe("/home/user/notes.md")
  })

  it("does not jump back when the tab navigated during the refresh", async () => {
    const result = await setup()
    const slow = deferred()
    window.api.readDir.mockImplementation(async (path) =>
      path === "/" ? slow.promise : readDir(path)
    )

    await act(async () => result.current.refresh())
    await act(() => result.current.navigate("1", "/home"))
    await act(async () => slow.resolve(tree["/"]))

    expect(tab(result).path).toBe("/home")
  })
})

describe("background stats", () => {
  const stat = (name, size) => ({ name, size, lastModified: new Date(1000), pending: false })

  it("asks for stats of every loaded entry", async () => {
    const result = await setup()
    await act(() => result.current.navigate("1", "/home/user"))
    expect(window.api.statEntries).toHaveBeenLastCalledWith("/home/user", ["notes.md", "todo.md"])
  })

  it("merges stats that arrive quickly into the first update", async () => {
    const result = await setup()
    window.api.statEntries.mockImplementation(async () => [stat("notes.md", 42)])

    await act(() => result.current.navigate("1", "/home/user"))

    expect(tab(result).files).toEqual([
      { ...file("notes.md"), ...stat("notes.md", 42) },
      file("todo.md")
    ])
  })

  it("shows the listing first and merges slow stats later", async () => {
    const result = await setup()
    const slow = deferred()
    window.api.statEntries.mockImplementation(() => slow.promise)

    await act(() => result.current.navigate("1", "/home/user"))
    expect(tab(result).files).toEqual(tree["/home/user"])

    await act(async () => slow.resolve([stat("todo.md", 7)]))
    expect(tab(result).files).toEqual([
      file("notes.md"),
      { ...file("todo.md"), ...stat("todo.md", 7) }
    ])
  })

  it("drops slow stats when the tab moved on", async () => {
    const result = await setup()
    const slow = deferred()
    window.api.statEntries.mockImplementation((path) =>
      path === "/home/user" ? slow.promise : Promise.resolve([])
    )

    await act(() => result.current.navigate("1", "/home/user"))
    await act(() => result.current.navigate("1", "/home"))
    await act(async () => slow.resolve([stat("user", 99)]))

    expect(tab(result).files).toEqual(tree["/home"])
  })

  it("ignores a stats result that is not a list", async () => {
    const result = await setup()
    window.api.statEntries.mockImplementation(async () => ({ error: "EACCES" }))

    await act(() => result.current.navigate("1", "/home/user"))

    expect(tab(result).files).toEqual(tree["/home/user"])
  })
})
