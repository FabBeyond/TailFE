import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, render } from "@testing-library/react"
import { SearchProvider, useSearch } from "../src/renderer/src/hooks/useSearch.jsx"
import { UIProvider, useUI } from "../src/renderer/src/hooks/useUI.jsx"
import { mockApi } from "./helpers.js"

let ctx, ui, sendResults, unsubscribe

function Probe() {
  //eslint-disable-next-line
  ctx = useSearch()
  //eslint-disable-next-line
  ui = useUI()
  return null
}

function setup() {
  return render(
    <UIProvider>
      <SearchProvider>
        <Probe />
      </SearchProvider>
    </UIProvider>
  )
}

const entry = (name) => ({ name, path: `/home/${name}`, isDirectory: false })
const lastSearchId = () => window.api.search.mock.lastCall[0]

beforeEach(() => {
  unsubscribe = vi.fn()
  mockApi({
    search: vi.fn(async () => {}),
    onSearchResults: vi.fn((cb) => {
      sendResults = cb
      return unsubscribe
    })
  })
})

describe("SearchProvider", () => {
  it("starts with no results, no term and nothing running", () => {
    setup()
    expect(ctx.results).toEqual([])
    expect(ctx.term).toBe("")
    expect(ctx.done).toBe(true)
  })

  it("search asks the main process to search the folder for the term", () => {
    setup()
    act(() => ctx.search("/home", "report"))
    expect(window.api.search).toHaveBeenCalledWith(expect.any(Number), "/home", "report")
  })

  it("search opens the results overlay and marks the search as running", () => {
    setup()
    act(() => ctx.search("/home", "report"))
    expect(ui.overlay).toEqual({ type: "searchresults" })
    expect(ctx.term).toBe("report")
    expect(ctx.done).toBe(false)
  })

  it("every search gets a new id", () => {
    setup()
    act(() => ctx.search("/home", "a"))
    const first = lastSearchId()
    act(() => ctx.search("/home", "b"))
    expect(lastSearchId()).not.toBe(first)
  })

  it("collects results as they stream in", () => {
    setup()
    act(() => ctx.search("/home", "a"))
    const id = lastSearchId()
    act(() => sendResults({ id, entries: [entry("a1")], done: false }))
    act(() => sendResults({ id, entries: [entry("a2")], done: false }))
    expect(ctx.results.map((r) => r.name)).toEqual(["a1", "a2"])
    expect(ctx.done).toBe(false)
  })

  it("marks the search as done when the main process says so", () => {
    setup()
    act(() => ctx.search("/home", "a"))
    const id = lastSearchId()
    act(() => sendResults({ id, entries: [entry("a1")], done: true }))
    expect(ctx.results.map((r) => r.name)).toEqual(["a1"])
    expect(ctx.done).toBe(true)
  })

  it("ignores results from an earlier search", () => {
    setup()
    act(() => ctx.search("/home", "old"))
    const oldId = lastSearchId()
    act(() => ctx.search("/home", "new"))
    act(() => sendResults({ id: oldId, entries: [entry("old1")], done: true }))
    expect(ctx.results).toEqual([])
    expect(ctx.done).toBe(false)
  })

  it("a new search clears the results of the previous one", () => {
    setup()
    act(() => ctx.search("/home", "a"))
    act(() => sendResults({ id: lastSearchId(), entries: [entry("a1")], done: true }))
    act(() => ctx.search("/home", "b"))
    expect(ctx.results).toEqual([])
    expect(ctx.term).toBe("b")
  })

  it("stops listening for results on unmount", () => {
    const { unmount } = setup()
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })
})
