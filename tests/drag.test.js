import { beforeEach, describe, expect, it, vi } from "vitest"
import { importForPlatform } from "./helpers.js"
import { moveFiles } from "../src/renderer/src/utils/fileActions.js"
import { badgeText, fitName, makeDragIcon } from "../src/renderer/src/utils/dragIcon.js"

vi.mock("../src/renderer/src/utils/fileActions.js", () => ({ moveFiles: vi.fn() }))
vi.mock("../src/renderer/src/utils/dragIcon.js", async (importOriginal) => ({
  ...(await importOriginal()),
  makeDragIcon: vi.fn(async () => "icon")
}))

const DRAG = "../src/renderer/src/utils/drag.js"

const move = (x, y = 0) =>
  window.dispatchEvent(new MouseEvent("mousemove", { clientX: x, clientY: y }))
const upOn = (el, init = {}) =>
  el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, ...init }))
const $ = (id) => document.querySelector(`[data-id="${id}"]`)

function setRect(el, left, top, width = 50, height = 20) {
  el.getBoundingClientRect = () => ({ left, top, right: left + width, bottom: top + height })
}

beforeEach(() => {
  document.body.innerHTML = `
    <div class="tab-list">
      <div class="file" data-id="/a"></div>
      <div class="file selected" data-id="/b"></div>
      <div class="file selected" data-id="/c"></div>
      <div class="file" data-id="/dir" data-is-directory="true"></div>
    </div>`
  ;["/a", "/b", "/c", "/dir"].forEach((id, i) => setRect($(id), 0, i * 30))
  vi.mocked(moveFiles).mockClear()
})

function makeStates(path = "/home") {
  return {
    current: {
      getPath: () => path,
      activeTab: "1",
      setSelectedFiles: vi.fn(),
      dragDeadzone: 20,
      refresh: vi.fn()
    }
  }
}

describe("startDrag (box selection)", async () => {
  const { startDrag } = await importForPlatform("linux", DRAG)

  it("ignores buttons other than left", () => {
    const setSelected = vi.fn()
    startDrag({ button: 2, clientX: 0, clientY: 0 }, document.createElement("div"), setSelected)
    upOn(document.body)
    expect(setSelected).not.toHaveBeenCalled()
  })

  it("draws the box and selects the files inside it", () => {
    const box = document.createElement("div")
    const setSelected = vi.fn()
    startDrag({ button: 0, clientX: 10, clientY: 5 }, box, setSelected)

    move(40, 45)
    expect(box.style).toMatchObject({
      display: "block",
      left: "10px",
      top: "5px",
      width: "30px",
      height: "40px"
    })

    upOn(document.body)
    expect(setSelected).toHaveBeenCalledWith(["/a", "/b"])
    expect(box.style.display).toBe("none")
  })
})

const dragEvent = (target, init = {}) => ({
  target,
  ctrlKey: false,
  preventDefault: vi.fn(),
  ...init,
  dataTransfer: { types: ["Files"], files: [], dropEffect: "", ...init.dataTransfer }
})
const dropped = (...paths) => ({ files: paths.map((path) => ({ path })) })

beforeEach(() => {
  window.api.startDrag = vi.fn()
  window.api.getPathForFile = vi.fn((f) => f.path)
  vi.mocked(makeDragIcon).mockClear()
})

describe("onFileDragStart (linux)", async () => {
  const { onFileDragStart } = await importForPlatform("linux", DRAG)

  it("drags all selected rows with the grabbed row's icon and a count", async () => {
    $("/c").innerHTML = "<svg></svg>"
    const e = dragEvent($("/c"))
    await onFileDragStart(e, makeStates())

    expect(e.preventDefault).toHaveBeenCalled()
    expect(makeDragIcon).toHaveBeenCalledWith($("/c").querySelector("svg"), 2, "c")
    expect(window.api.startDrag).toHaveBeenCalledWith(["/b", "/c"], "icon")
  })

  it("selects and drags only an unselected row", async () => {
    const states = makeStates()
    await onFileDragStart(dragEvent($("/a")), states)

    expect(states.current.setSelectedFiles).toHaveBeenCalledWith(["/a"])
    expect(makeDragIcon).toHaveBeenCalledWith(null, 1, "a")
    expect(window.api.startDrag).toHaveBeenCalledWith(["/a"], "icon")
  })

  it("falls back to the app icon when drawing fails", async () => {
    vi.mocked(makeDragIcon).mockRejectedValueOnce(new Error("no canvas"))
    await onFileDragStart(dragEvent($("/a")), makeStates())
    expect(window.api.startDrag).toHaveBeenCalledWith(["/a"])
  })

  it("lets text in the rename input drag as text", async () => {
    const input = document.createElement("input")
    $("/a").append(input)
    const e = dragEvent(input)
    await onFileDragStart(e, makeStates())

    expect(e.preventDefault).not.toHaveBeenCalled()
    expect(window.api.startDrag).not.toHaveBeenCalled()
  })
})

describe("badgeText", () => {
  it("shows the count, capped at 99+", () => {
    expect(badgeText(7)).toBe("7")
    expect(badgeText(99)).toBe("99")
    expect(badgeText(100)).toBe("99+")
  })
})

describe("fitName", () => {
  const measure = (text) => text.length

  it("keeps names that fit", () => {
    expect(fitName("clip.mp4", 8, measure)).toBe("clip.mp4")
  })

  it("shortens the middle and keeps the extension", () => {
    expect(fitName("Wurmitzer_FictionalTrailer.mp4", 16, measure)).toBe("Wurmitz…iler.mp4")
  })

  it("shortens the end of names without an extension", () => {
    expect(fitName("a-very-long-folder", 8, measure)).toBe("a-very-…")
  })

  it("falls back to an end ellipsis when the extension alone is too wide", () => {
    expect(fitName("x.averyverylongextension", 8, measure)).toBe("x.avery…")
  })
})

describe("onFileDragOver and onFileDragLeave (linux)", async () => {
  const { onFileDragOver, onFileDragLeave } = await importForPlatform("linux", DRAG)

  it("accepts file drags over a folder and highlights it", () => {
    const e = dragEvent($("/dir"))
    onFileDragOver(e, makeStates())

    expect(e.preventDefault).toHaveBeenCalled()
    expect(e.dataTransfer.dropEffect).toBe("move")
    expect($("/dir").classList.contains("drop-target")).toBe(true)
  })

  it("shows a copy when ctrl is held", () => {
    const e = dragEvent($("/dir"), { ctrlKey: true })
    onFileDragOver(e, makeStates())
    expect(e.dataTransfer.dropEffect).toBe("copy")
  })

  it("accepts drops on a file without highlighting it", () => {
    const e = dragEvent($("/a"))
    onFileDragOver(e, makeStates())

    expect(e.preventDefault).toHaveBeenCalled()
    expect($("/a").classList.contains("drop-target")).toBe(false)
  })

  it("ignores drags that carry no files", () => {
    const e = dragEvent($("/dir"), { dataTransfer: { types: ["text/plain"] } })
    onFileDragOver(e, makeStates())
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("clears the highlight only when leaving the list", () => {
    const list = document.querySelector(".tab-list")
    onFileDragOver(dragEvent($("/dir")), makeStates())

    onFileDragLeave({ currentTarget: list, relatedTarget: $("/a") })
    expect($("/dir").classList.contains("drop-target")).toBe(true)

    onFileDragLeave({ currentTarget: list, relatedTarget: document.body })
    expect($("/dir").classList.contains("drop-target")).toBe(false)
  })
})

describe("onFileDrop (linux)", async () => {
  const { onFileDragOver, onFileDrop } = await importForPlatform("linux", DRAG)

  it("moves dropped files into the folder under the pointer", async () => {
    const states = makeStates()
    const e = dragEvent($("/dir"), { dataTransfer: dropped("/tmp/x.txt", "/tmp/y.txt") })
    await onFileDrop(e, states)

    expect(e.preventDefault).toHaveBeenCalled()
    expect(moveFiles).toHaveBeenCalledWith(
      ["/tmp/x.txt", "/tmp/y.txt"],
      "/dir",
      false,
      states.current.refresh
    )
  })

  it("copies when ctrl is held", async () => {
    const states = makeStates()
    await onFileDrop(
      dragEvent($("/dir"), { ctrlKey: true, dataTransfer: dropped("/tmp/x.txt") }),
      states
    )
    expect(moveFiles).toHaveBeenCalledWith(["/tmp/x.txt"], "/dir", true, states.current.refresh)
  })

  it("drops onto a file go into the open folder", async () => {
    const states = makeStates("/home")
    await onFileDrop(dragEvent($("/a"), { dataTransfer: dropped("/tmp/x.txt") }), states)
    expect(moveFiles).toHaveBeenCalledWith(["/tmp/x.txt"], "/home", false, states.current.refresh)
  })

  it("skips files that are already in the target folder", async () => {
    await onFileDrop(
      dragEvent($("/a"), { dataTransfer: dropped("/home/a.txt") }),
      makeStates("/home")
    )
    expect(moveFiles).not.toHaveBeenCalled()
  })

  it("clears the folder highlight", async () => {
    onFileDragOver(dragEvent($("/dir")), makeStates())
    await onFileDrop(dragEvent($("/dir"), { dataTransfer: dropped("/tmp/x.txt") }), makeStates())
    expect($("/dir").classList.contains("drop-target")).toBe(false)
  })
})

describe("file drag (windows)", async () => {
  const { onFileDragStart, onFileDrop } = await importForPlatform("win32", DRAG)

  it("does not drag drives in This PC", async () => {
    const states = makeStates("/")
    await onFileDragStart(dragEvent($("/a")), states)

    expect(states.current.setSelectedFiles).not.toHaveBeenCalled()
    expect(makeDragIcon).not.toHaveBeenCalled()
    expect(window.api.startDrag).not.toHaveBeenCalled()
  })

  it("ignores drops in This PC", async () => {
    const e = dragEvent($("/dir"), { dataTransfer: dropped("C:/x.txt") })
    await onFileDrop(e, makeStates("/"))

    expect(e.preventDefault).not.toHaveBeenCalled()
    expect(moveFiles).not.toHaveBeenCalled()
  })

  it("drags normally inside a drive", async () => {
    await onFileDragStart(dragEvent($("/a")), makeStates("C:/Users"))
    expect(window.api.startDrag).toHaveBeenCalledWith(["/a"], "icon")
  })

  it("turns dropped Windows paths into app paths", async () => {
    const states = makeStates("C:/Users")
    await onFileDrop(dragEvent($("/dir"), { dataTransfer: dropped("D:\\Photos\\x.jpg") }), states)
    expect(moveFiles).toHaveBeenCalledWith(
      ["D:/Photos/x.jpg"],
      "/dir",
      false,
      states.current.refresh
    )
  })
})
