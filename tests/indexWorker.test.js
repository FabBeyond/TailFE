// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs/promises"
import os from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"

const WORKER = fileURLToPath(new URL("../src/main/indexWorker.js", import.meta.url))

let tmp, root, dbPath, worker

const start = () => {
  worker = new Worker(WORKER, { workerData: { dbPath } })
  return worker
}
const reply = (types) =>
  new Promise((resolve, reject) => {
    const onMessage = (msg) => {
      if (!types.includes(msg.type)) return
      worker.off("message", onMessage)
      resolve(msg)
    }
    worker.on("message", onMessage)
    worker.once("error", reject)
  })
const scan = async (dir = root) => {
  const done = reply(["scanned", "scan-failed"])
  worker.postMessage({ type: "scan", root: dir })
  return done
}
const search = async (term, dir = root) => {
  const done = reply(["results"])
  worker.postMessage({ type: "search", id: 1, dir, term })
  return (await done).entries
}
const names = async (term, dir) => (await search(term, dir)).map((e) => e.name).sort()
const touch = async (...parts) => {
  const path = join(root, ...parts)
  await fs.mkdir(join(path, ".."), { recursive: true })
  await fs.writeFile(path, "")
  return path
}

beforeEach(async () => {
  tmp = await fs.mkdtemp(join(os.tmpdir(), "tailfe-index-"))
  root = join(tmp, "root")
  dbPath = join(tmp, "index.db")
  await fs.mkdir(root)
  start()
})
afterEach(async () => {
  await worker.terminate()
  await fs.rm(tmp, { recursive: true, force: true })
})

describe("index worker", () => {
  it("reports a finished scan of its root", async () => {
    expect(await scan()).toEqual({ type: "scanned", root })
  })

  it("finds files by any part of their name, ignoring case", async () => {
    await touch("Hello_World.txt")
    await scan()
    expect(await names("o_w")).toEqual(["Hello_World.txt"])
    expect(await names("WORLD")).toEqual(["Hello_World.txt"])
    expect(await names("nope")).toEqual([])
  })

  it("finds names with terms shorter than three characters", async () => {
    await touch("notes.md")
    await scan()
    expect(await names("md")).toEqual(["notes.md"])
    expect(await names("n")).toEqual(["notes.md"])
  })

  it("treats % and _ in the term as plain characters", async () => {
    await touch("a_b.txt")
    await touch("axb.txt")
    await touch("100%.txt")
    await touch("1000.txt")
    await scan()
    expect(await names("a_b")).toEqual(["a_b.txt"])
    expect(await names("0%")).toEqual(["100%.txt"])
  })

  it("returns entries in the same shape as read-dir", async () => {
    const path = await touch("match.txt")
    await scan()
    expect(await search("match")).toEqual([
      {
        name: "match.txt",
        path,
        isDirectory: false,
        symlink: false,
        size: null,
        lastModified: null,
        pending: true
      }
    ])
  })

  it("marks folders and symlinks", async () => {
    await fs.mkdir(join(root, "match-dir"))
    await fs.symlink(join(root, "match-dir"), join(root, "match-link"))
    await scan()
    const byName = Object.fromEntries((await search("match")).map((e) => [e.name, e]))
    expect(byName["match-dir"]).toMatchObject({ isDirectory: true, symlink: false })
    expect(byName["match-link"]).toMatchObject({ isDirectory: false, symlink: true })
  })

  it("does not follow symlinked folders", async () => {
    await touch("real", "inside-match.txt")
    await fs.symlink(join(root, "real"), join(root, "alias"))
    await scan()
    expect((await search("inside")).map((e) => e.path)).toEqual([
      join(root, "real", "inside-match.txt")
    ])
  })

  it("indexes nested folders", async () => {
    await touch("a", "b", "c", "deep-match.txt")
    await scan()
    expect(await names("deep")).toEqual(["deep-match.txt"])
  })

  it("only returns paths below the searched folder", async () => {
    await touch("a", "match-1.txt")
    await touch("ab", "match-2.txt")
    await touch("b", "match-3.txt")
    await scan()
    expect(await names("match", join(root, "a"))).toEqual(["match-1.txt"])
  })

  it("does not return the searched folder itself", async () => {
    await touch("match-dir", "inner.txt")
    await scan()
    expect(await names("match", join(root, "match-dir"))).toEqual([])
  })

  it("skips node_modules and .git", async () => {
    await touch("node_modules", "pkg", "match.js")
    await touch(".git", "match")
    await scan()
    expect(await names("match")).toEqual([])
    expect(await names("node_modules")).toEqual([])
  })

  it("picks up new, renamed and deleted files on the next scan", async () => {
    await touch("sub", "notes.md")
    await touch("gone.txt")
    await scan()

    await fs.rename(join(root, "sub", "notes.md"), join(root, "sub", "todo.md"))
    await fs.rm(join(root, "gone.txt"))
    await touch("sub", "fresh.txt")
    await scan()

    expect(await names("notes")).toEqual([])
    expect(await names("gone")).toEqual([])
    expect(await names("todo")).toEqual(["todo.md"])
    expect(await names("fresh")).toEqual(["fresh.txt"])
  })

  it("drops everything inside a deleted folder", async () => {
    await touch("doomed", "deep", "match.txt")
    await scan()
    await fs.rm(join(root, "doomed"), { recursive: true })
    await scan()
    expect(await names("match")).toEqual([])
    expect(await names("deep")).toEqual([])
    expect(await names("doomed")).toEqual([])
  })

  it("replaces an entry whose type changed", async () => {
    await touch("thing")
    await scan()
    await fs.rm(join(root, "thing"))
    await touch("thing", "inside.txt")
    await scan()
    expect(await search("thing")).toEqual([
      expect.objectContaining({ name: "thing", isDirectory: true })
    ])
    expect(await names("inside")).toEqual(["inside.txt"])
  })

  it("re-reads a single folder on refresh", async () => {
    await scan()
    await touch("later.txt")
    worker.postMessage({ type: "refresh", dir: root })
    await vi.waitFor(async () => expect(await names("later")).toEqual(["later.txt"]))
  })

  it("keeps the index between restarts", async () => {
    await touch("kept.txt")
    await scan()
    await worker.terminate()
    start()
    expect(await names("kept")).toEqual(["kept.txt"])
  })

  it("caps a search at 5000 results", async () => {
    await Promise.all(
      Array.from({ length: 5001 }, (_, i) => fs.writeFile(join(root, `match-${i}`), ""))
    )
    await scan()
    expect(await search("match")).toHaveLength(5000)
  })
})
