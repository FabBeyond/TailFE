import { app } from "electron"
import { join, sep } from "node:path"
import createIndexWorker from "./indexWorker?nodeWorker"

const RESCAN_MS = 10 * 60_000

let worker = null
let nextId = 0

const pending = new Map()
const roots = []
const scanned = new Set()

export function startIndex(rootPaths) {
  worker = createIndexWorker({
    workerData: { dbPath: join(app.getPath("userData"), "index.db") }
  })
  worker.on("message", (msg) => {
    if (msg.type === "scanned") scanned.add(msg.root)
    if (msg.type === "scan-failed")
      console.error(`index scan of ${msg.root} failed: ${msg.message}`)
    if (msg.type === "results") {
      pending.get(msg.id)?.(msg.entries)
      pending.delete(msg.id)
    }
  })
  worker.on("error", (err) => {
    console.error("index worker crashed:", err)
    worker = null
    scanned.clear()
    for (const resolve of pending.values()) resolve([])
    pending.clear()
  })

  roots.push(...rootPaths)
  const scanAll = () => roots.forEach((root) => worker?.postMessage({ type: "scan", root }))
  scanAll()
  setInterval(scanAll, RESCAN_MS).unref()
}

export function isIndexed(dir) {
  return roots.some(
    (root) =>
      scanned.has(root) && (dir === root || dir.startsWith(root.endsWith(sep) ? root : root + sep))
  )
}

export function queryIndex(dir, term) {
  if (!worker) return Promise.resolve([])
  const id = ++nextId

  return new Promise((resolve) => {
    pending.set(id, resolve)
    worker.postMessage({ type: "search", id, dir, term })
  })
}

export function refreshIndex(dir) {
  worker?.postMessage({ type: "refresh", dir })
}
