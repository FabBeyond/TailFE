import { parentPort, workerData } from "node:worker_threads"
import { DatabaseSync } from "node:sqlite"
import fs from "node:fs/promises"
import { join, sep } from "node:path"

const EXCLUDED = new Set(["node_modules", ".git"])
const BATCH = 500
const LIMIT = 5000

const db = new DatabaseSync(workerData.dbPath)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY,
    path TEXT NOT NULL UNIQUE,
    dir TEXT NOT NULL,
    name TEXT NOT NULL,
    is_dir INTEGER NOT NULL,
    is_link INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS files_dir ON files(dir);
  CREATE TABLE IF NOT EXISTS dirs (path TEXT PRIMARY KEY, mtime REAL NOT NULL);
  CREATE VIRTUAL TABLE IF NOT EXISTS files_fts USING fts5(

    name, content='files', content_rowid='id', tokenize='trigram'
  );

  CREATE TRIGGER IF NOT EXISTS files_ai AFTER INSERT ON files BEGIN
    INSERT INTO files_fts(rowid, name) VALUES (new.id, new.name);
  END;
  CREATE TRIGGER IF NOT EXISTS files_ad AFTER DELETE ON files BEGIN
    INSERT INTO files_fts(files_fts, rowid, name) VALUES ('delete', old.id, old.name);
  END;
`)

const q = {
  dirMtime: db.prepare("SELECT mtime FROM dirs WHERE path = ?"),
  setDirMtime: db.prepare("INSERT OR REPLACE INTO dirs(path, mtime) VALUES (?, ?)"),
  children: db.prepare("SELECT path, name, is_dir FROM files WHERE dir = ?"),
  childDirs: db.prepare("SELECT path FROM files WHERE dir = ? AND is_dir = 1"),
  insert: db.prepare(
    "INSERT OR IGNORE INTO files(path, dir, name, is_dir, is_link) VALUES (?, ?, ?, ?, ?)"
  ),
  removeFiles: db.prepare("DELETE FROM files WHERE path = ? OR (path > ? AND path < ?)"),
  removeDirs: db.prepare("DELETE FROM dirs WHERE path = ? OR (path > ? AND path < ?)"),
  search: db.prepare(`
    SELECT f.path, f.name, f.is_dir, f.is_link
    FROM files_fts JOIN files f ON f.id = files_fts.rowid
    WHERE files_fts.name LIKE ? AND f.path > ? AND f.path < ?
  `)
}

function range(path) {
  const lo = path.endsWith(sep) ? path : path + sep
  return [lo, lo.slice(0, -1) + String.fromCharCode(sep.charCodeAt(0) + 1)]
}

function removeTree(path) {
  const [lo, hi] = range(path)

  q.removeFiles.run(path, lo, hi)
  q.removeDirs.run(path, lo, hi)
}

async function scanDir(path) {
  let stats

  try {
    stats = await fs.stat(path)
  } catch {
    removeTree(path)
    return []
  }

  if (q.dirMtime.get(path)?.mtime === stats.mtimeMs) {
    return q.childDirs.all(path).map((r) => r.path)
  }

  let entries
  try {
    entries = await fs.readdir(path, { withFileTypes: true })
  } catch {
    return []
  }

  const fresh = new Map(entries.filter((e) => !EXCLUDED.has(e.name)).map((e) => [e.name, e]))
  for (const old of q.children.all(path)) {
    const now = fresh.get(old.name)
    if (!now || now.isDirectory() !== Boolean(old.is_dir)) removeTree(old.path)
  }
  for (const [name, e] of fresh) {
    q.insert.run(join(path, name), path, name, e.isDirectory() ? 1 : 0, e.isSymbolicLink() ? 1 : 0)
  }
  q.setDirMtime.run(path, stats.mtimeMs)

  return [...fresh.values()].filter((e) => e.isDirectory()).map((e) => join(path, e.name))
}

async function scan(root) {
  const stack = [root]
  let count = 0
  db.exec("BEGIN")

  try {
    while (stack.length) {
      stack.push(...(await scanDir(stack.pop())))
      if (++count % BATCH === 0) {
        db.exec("COMMIT")
        db.exec("BEGIN")
      }
    }
  } finally {
    db.exec("COMMIT")
  }
}

function search(dir, term) {
  const [lo, hi] = range(dir)
  const needle = term.toLowerCase()
  const results = []

  for (const r of q.search.iterate(`%${term}%`, lo, hi)) {
    if (!r.name.toLowerCase().includes(needle)) continue

    results.push({
      name: r.name,
      path: r.path,
      isDirectory: r.is_dir === 1,
      symlink: r.is_link === 1,
      size: null,
      lastModified: null,
      pending: true
    })
    if (results.length >= LIMIT) break
  }

  return results
}

let chain = Promise.resolve()
const enqueue = (fn) => {
  const run = chain.then(fn)
  chain = run.catch(() => {})
  return run
}

parentPort.on("message", (msg) => {
  if (msg.type === "scan") {
    enqueue(() => scan(msg.root)).then(
      () => parentPort.postMessage({ type: "scanned", root: msg.root }),
      (err) => parentPort.postMessage({ type: "scan-failed", root: msg.root, message: err.message })
    )
  } else if (msg.type === "refresh") {
    enqueue(() => scanDir(msg.dir)).catch((err) =>
      parentPort.postMessage({ type: "scan-failed", root: msg.dir, message: err.message })
    )
  } else if (msg.type === "search") {
    parentPort.postMessage({ type: "results", id: msg.id, entries: search(msg.dir, msg.term) })
  }
})
