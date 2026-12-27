// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import { join, sep } from "node:path"

let fakeWorker
const createIndexWorker = vi.fn(() => fakeWorker)
vi.mock("electron", () => ({ app: { getPath: (name) => `/fake/${name}` } }))
vi.mock("../src/main/indexWorker?nodeWorker", () => ({ default: createIndexWorker }))

const home = join(sep, "home", "fab")
let index

const posted = (type) =>
  fakeWorker.postMessage.mock.calls.map(([m]) => m).filter((m) => m.type === type)
const emit = (msg) => fakeWorker.emit("message", msg)

beforeEach(async () => {
  fakeWorker = Object.assign(new EventEmitter(), { postMessage: vi.fn() })
  createIndexWorker.mockClear()
  vi.resetModules()
  index = await import("../src/main/fileIndex.js")
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("startIndex", () => {
  it("opens index.db in the userData folder", () => {
    index.startIndex([home])
    expect(createIndexWorker).toHaveBeenCalledWith({
      workerData: { dbPath: join("/fake/userData", "index.db") }
    })
  })

  it("asks the worker to scan every root", () => {
    index.startIndex([home, join(sep, "data")])
    expect(posted("scan")).toEqual([
      { type: "scan", root: home },
      { type: "scan", root: join(sep, "data") }
    ])
  })

  it("rescans every root every ten minutes", () => {
    vi.useFakeTimers()
    index.startIndex([home])
    vi.advanceTimersByTime(10 * 60_000 - 1)
    expect(posted("scan")).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(posted("scan")).toHaveLength(2)
  })
})

describe("isIndexed", () => {
  it("is false before the index was started", () => {
    expect(index.isIndexed(home)).toBe(false)
  })

  it("is false until the root's first scan finished", () => {
    index.startIndex([home])
    expect(index.isIndexed(home)).toBe(false)
    emit({ type: "scanned", root: home })
    expect(index.isIndexed(home)).toBe(true)
  })

  it("covers every folder below a scanned root", () => {
    index.startIndex([home])
    emit({ type: "scanned", root: home })
    expect(index.isIndexed(join(home, "docs", "deep"))).toBe(true)
  })

  it("does not cover folders outside the roots", () => {
    index.startIndex([home])
    emit({ type: "scanned", root: home })
    expect(index.isIndexed(join(sep, "home"))).toBe(false)
    expect(index.isIndexed(join(sep, "etc"))).toBe(false)
  })

  it("does not cover a sibling whose name starts with the root's name", () => {
    index.startIndex([home])
    emit({ type: "scanned", root: home })
    expect(index.isIndexed(home + "ian")).toBe(false)
  })

  it("handles a root that ends with a separator", () => {
    index.startIndex([sep])
    emit({ type: "scanned", root: sep })
    expect(index.isIndexed(join(sep, "usr"))).toBe(true)
  })

  it("stays false for a root whose scan failed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    index.startIndex([home])
    emit({ type: "scan-failed", root: home, message: "boom" })
    expect(index.isIndexed(home)).toBe(false)
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("boom"))
  })
})

describe("queryIndex", () => {
  it("resolves with the entries the worker sends for that query", async () => {
    index.startIndex([home])
    const first = index.queryIndex(home, "a")
    const second = index.queryIndex(join(home, "docs"), "b")
    const [firstMsg, secondMsg] = posted("search")

    expect(firstMsg).toMatchObject({ dir: home, term: "a" })
    expect(secondMsg).toMatchObject({ dir: join(home, "docs"), term: "b" })
    expect(firstMsg.id).not.toBe(secondMsg.id)

    emit({ type: "results", id: secondMsg.id, entries: ["second"] })
    emit({ type: "results", id: firstMsg.id, entries: ["first"] })

    await expect(first).resolves.toEqual(["first"])
    await expect(second).resolves.toEqual(["second"])
  })

  it("resolves empty without a worker", async () => {
    await expect(index.queryIndex(home, "a")).resolves.toEqual([])
  })
})

describe("refreshIndex", () => {
  it("asks the worker to re-read a folder", () => {
    index.startIndex([home])
    index.refreshIndex(join(home, "docs"))
    expect(posted("refresh")).toEqual([{ type: "refresh", dir: join(home, "docs") }])
  })

  it("does nothing without a worker", () => {
    expect(() => index.refreshIndex(home)).not.toThrow()
  })
})

describe("worker crash", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}))

  it("does not throw out of the main process", () => {
    index.startIndex([home])
    expect(() => fakeWorker.emit("error", new Error("crash"))).not.toThrow()
  })

  it("stops treating any folder as indexed", () => {
    index.startIndex([home])
    emit({ type: "scanned", root: home })
    fakeWorker.emit("error", new Error("crash"))
    expect(index.isIndexed(home)).toBe(false)
  })

  it("resolves queries that were waiting with no results", async () => {
    index.startIndex([home])
    const waiting = index.queryIndex(home, "a")
    fakeWorker.emit("error", new Error("crash"))
    await expect(waiting).resolves.toEqual([])
  })

  it("answers later queries empty without contacting the dead worker", async () => {
    index.startIndex([home])
    fakeWorker.emit("error", new Error("crash"))
    await expect(index.queryIndex(home, "a")).resolves.toEqual([])
    expect(posted("search")).toEqual([])
  })

  it("does not post scheduled rescans to the dead worker", () => {
    vi.useFakeTimers()
    index.startIndex([home])
    fakeWorker.emit("error", new Error("crash"))
    vi.advanceTimersByTime(10 * 60_000)
    expect(posted("scan")).toHaveLength(1)
  })
})
