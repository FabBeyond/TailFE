import { execFile, spawn } from "node:child_process"
import fs from "node:fs/promises"
import { promisify } from "node:util"
import { basename, join, dirname, resolve, sep, extname, isAbsolute } from "node:path"
import { app, ipcMain, nativeImage, shell, dialog } from "electron"
import { openPromise } from "yauzl"
import { pipeline } from "node:stream/promises"
import { createWriteStream, watch } from "node:fs"
import { ZipArchive } from "archiver"
import icon from "../../resources/icon.png?asset"
import { randomUUID } from "node:crypto"
import { getMainWindow } from "./index.js"
import { isIndexed, queryIndex, refreshIndex } from "./fileIndex.js"

const FILE_MANAGER_DESKTOP_IDS = [
  "org.gnome.nautilus.desktop",
  "nautilus.desktop",
  "org.gnome.Nautilus.desktop",
  "dolphin.desktop",
  "org.kde.dolphin.desktop",
  "nemo.desktop",
  "pcmanfm.desktop",
  "pcmanfm-qt.desktop",
  "thunar.desktop",
  "io.elementary.files.desktop"
]
const ALLOWED_PATHS = ["home", "desktop", "documents", "downloads", "music", "pictures", "videos"]
const DRIVE_PATHS = ["/mnt/", "/media/", "/run/media/"]
const CONFIG_FILES = ["settings", "folder-settings"]

const configPath = (name) => {
  if (!CONFIG_FILES.includes(name)) throw new Error(`Unknown config file: ${name}`)
  return join(app.getPath("userData"), `${name}.json`)
}
const themesDir = () => join(app.getPath("userData"), "themes")
const EXECUTABLE_EXTENSIONS = [
  "exe",
  "com",
  "bat",
  "cmd",
  "ps1",
  "vbs",
  "js",
  "jse",
  "wsf",
  "wsh",
  "hta",
  "scr",
  "pif",
  "msi",
  "lnk",
  "url",
  "cpl",
  "reg",
  "jar",
  "app",
  "command",
  "tool",
  "terminal",
  "pkg",
  "mpkg",
  "webloc",
  "inetloc",
  "fileloc",
  "desktop",
  "AppImage",
  "sh",
  "run"
]
const EXTRACT_LIMITS = {
  maxEntries: 10_000,
  maxTotalBytes: 10 * 1024 ** 3,
  maxRatio: 100
}
let dragIcon = null
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\p{Cc}]/gu
const EXEC_CONFIRM_TTL = 60_000
let pendingExec = null
const PNG_DATA_URL = "data:image/png;base64,"
const watchers = new Map()
const activeSearch = new Map()

const execFileAsync = promisify(execFile)

async function hasDefaultProgram(path) {
  if (process.platform !== "linux") return true
  try {
    const { stdout: mimeType } = await execFileAsync("xdg-mime", ["query", "filetype", path])
    const { stdout: defaultApp } = await execFileAsync("xdg-mime", [
      "query",
      "default",
      mimeType.trim()
    ])
    const appDefault = defaultApp.trim()
    if (!appDefault) return false
    return !FILE_MANAGER_DESKTOP_IDS.includes(appDefault)
  } catch {
    return false
  }
}
function isValidDrive(drive) {
  if (!drive.source.startsWith("/dev/")) return false
  if (drive.target === "/") return true

  return DRIVE_PATHS.some((p) => drive.target.startsWith(p))
}

async function exists(path) {
  return fs.access(path).then(
    () => true,
    () => false
  )
}

function needsWarning(path, stats) {
  if (stats?.isDirectory()) return false

  const ext = extname(path).slice(1).toLowerCase()
  if (EXECUTABLE_EXTENSIONS.includes(ext)) return true
  if (process.platform === "win32") return false

  return stats?.isFile() && (stats.mode & 0o111) !== 0
}

// Thrown errors become { error: code }, so the renderer can map them with errorMessage()
function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return (await fn(...args)) ?? { success: true }
    } catch (err) {
      return { error: err.code ?? err.message }
    }
  })
}

async function listDrives() {
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
  const found = await Promise.all(letters.map(async (l) => ((await exists(`${l}:/`)) ? l : null)))
  return found
    .filter(Boolean)
    .map((l) => ({ name: `${l}:`, isDirectory: true, size: null, lastModified: null }))
}
function toPosix(path) {
  if (process.platform === "win32") return path.replaceAll("\\", "/")
  return path
}
function isDriveRoot(path) {
  return process.platform === "win32" && /^[A-Za-z]:[\\/]?$/.test(path)
}
function setWatchedDirs(sender, dirs) {
  const wanted = new Set(dirs.filter((d) => !(process.platform === "win32" && d === "/")))

  for (const [dir, w] of watchers) {
    if (!wanted.has(dir)) {
      w.watcher.close()
      clearTimeout(w.timer)
      watchers.delete(dir)
    }
  }

  for (const dir of wanted) {
    if (watchers.has(dir)) continue
    try {
      const entry = { timer: null }
      const notify = () => {
        clearTimeout(entry.timer)
        entry.timer = setTimeout(() => {
          if (!sender.isDestroyed()) sender.send("dir-changed", dir)
        }, 150)
      }
      entry.watcher = fs.watch(dir, { persistent: false }, notify)
      entry.watcher.on("error", () => {
        entry.watcher.close()
        watchers.delete(dir)
        notify()
      })
      watchers.set(dir, entry)
      //eslint-disable-next-line
    } catch {}
  }
}
async function readDir(dirPath) {
  if (process.platform === "win32" && dirPath === "/") return listDrives()
  const entries = await fs.readdir(dirPath, { withFileTypes: true })

  return entries.map((e) => ({
    name: e.name,
    path: join(dirPath, e.name),
    isDirectory: e.isDirectory(),
    symlink: e.isSymbolicLink(),
    size: null,
    lastModified: null,
    pending: true
  }))
}
function visibleName(name) {
  return name.replace(
    INVISIBLE_CHARS,
    (c) => `<U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}>`
  )
}
function fileIdentity(stats) {
  return stats ? `${stats.dev}:${stats.ino}:${stats.mtimeMs}:${stats.size}` : null
}
async function execConfirmEnabled() {
  try {
    const settings = JSON.parse(await fs.readFile(configPath("settings"), "utf8"))
    return settings.showExecutionConfirmation !== false
  } catch {
    return true
  }
}
function takeExecConfirmation(token, path, identity) {
  const pending = pendingExec
  pendingExec = null
  return (
    !!token &&
    pending?.token === token &&
    pending.path === path &&
    pending.identity === identity &&
    Date.now() < pending.expires
  )
}
function requestExecConfirmation(path, identity) {
  const token = randomUUID()
  pendingExec = { token, path, identity, expires: Date.now() + EXEC_CONFIRM_TTL }
  return {
    needsConfirm: true,
    token,
    name: visibleName(basename(path)),
    path: visibleName(path)
  }
}

async function listThemes() {
  await fs.mkdir(themesDir(), { recursive: true })
  const entries = await fs.readdir(themesDir(), { withFileTypes: true })
  const themes = await Promise.all(
    entries
      .filter((e) => e.isFile() && extname(e.name) === ".css")
      .map(async (e) => {
        const css = await fs.readFile(join(themesDir(), e.name), "utf-8").catch(() => null)
        return css === null ? null : { id: basename(e.name, ".css"), css }
      })
  )
  return themes.filter(Boolean)
}

export async function watchThemes(win) {
  await fs.mkdir(themesDir(), { recursive: true })
  let timer
  watch(themesDir(), () => {
    clearTimeout(timer)
    timer = setTimeout(async () => {
      if (!win.isDestroyed()) win.webContents.send("themes-changed", await listThemes())
    }, 100)
  })
}

const APP_DIRS = [
  join(app.getPath("home"), ".local/share/applications"),
  join(app.getPath("home"), ".local/share/flatpak/exports/share/applications"),
  "/var/lib/flatpak/exports/share/applications",
  "/usr/local/share/applications",
  "/usr/share/applications"
]

function parseDesktopEntry(text) {
  const section = text.split(/^\[/m).find((s) => s.startsWith("Desktop Entry]")) ?? ""
  const fields = {}
  for (const line of section.split("\n")) {
    const match = line.match(/^([A-Za-z]+)=(.*)$/)
    if (match && !(match[1] in fields)) fields[match[1]] = match[2]
  }

  return fields
}

async function findDesktopFile(id) {
  for (const dir of APP_DIRS) {
    const file = join(dir, id)
    const text = await fs.readFile(file, "utf8").catch(() => null)
    if (text) return { id, file, ...parseDesktopEntry(text) }
  }

  return null
}

async function appsForFile(path) {
  const { stdout } = await execFileAsync("xdg-mime", ["query", "filetype", path])
  const mime = stdout.trim()
  const ids = new Set()

  for (const dir of APP_DIRS) {
    const cache = await fs.readFile(join(dir, "mimeinfo.cache"), "utf8").catch(() => "")
    const line = cache.split("\n").find((l) => l.startsWith(`${mime}=`))
    line
      ?.slice(mime.length + 1)
      .split(";")
      .filter(Boolean)
      .forEach((id) => ids.add(id))
  }
  const entries = await Promise.all([...ids].map(findDesktopFile))

  return entries.filter((e) => e && e.NoDisplay !== "true" && e.Hidden !== "true")
}
async function getUniquePath(path) {
  for (let i = 0; ; i++) {
    const [, stem, ext] = basename(path).match(/^(\.*[^.]*)(.*)$/)
    const tempPath = i === 0 ? path : `${join(dirname(path), stem)} (${i})${ext}`
    if (!(await exists(tempPath))) {
      path = tempPath
      break
    }
  }
  return path
}

export function registerIpcHandlers() {
  handle("read-dir", async (dirPath) => {
    return readDir(dirPath)
  })
  handle("stat-entries", async (dirPath, names) => {
    return Promise.all(
      names.map(async (name) => {
        const path = join(dirPath, name)
        const stats = await fs.stat(path).catch(() => null)

        return {
          name: name,
          ...(stats && { isDirectory: stats.isDirectory() }),
          size: stats?.size ?? null,
          lastModified: stats?.mtime ?? null,
          needsExecWarning: needsWarning(path, stats) ?? null,
          permissionBits: stats && process.platform !== "win32" ? stats?.mode & 0o777 : null,
          pending: false
        }
      })
    )
  })
  handle("delete-file", async (filePath) => {
    if (isDriveRoot(filePath)) return { error: "EPERM" }
    await shell.trashItem(filePath)
    refreshIndex(dirname(filePath))
  })
  handle("create-folder", async (dir) => {
    for (let i = 1; ; i++) {
      const name = i === 1 ? "New Folder" : `New Folder (${i})`
      const path = toPosix(join(dir, name))
      try {
        await fs.mkdir(path)
        refreshIndex(dirname(path))
        return { path }
      } catch (err) {
        if (err.code !== "EEXIST") throw err
      }
    }
  })
  handle("rename", async (path, newPath, force) => {
    if (isDriveRoot(path)) return { error: "EPERM" }

    const from = await fs.lstat(path)
    const to = await fs.lstat(newPath).catch(() => null)

    if (to && (from.dev !== to.dev || from.ino !== to.ino)) {
      if (!force) return { error: "EEXIST" }
      await shell.trashItem(newPath)
    }

    await fs.rename(path, newPath)
    refreshIndex(dirname(path))
  })
  handle("open-file", async (path, token) => {
    const stats = await fs.stat(path).catch(() => null)
    if (needsWarning(path, stats) && (await execConfirmEnabled())) {
      const identity = fileIdentity(stats)
      if (!takeExecConfirmation(token, path, identity))
        return requestExecConfirmation(path, identity)
    }

    if (!(await hasDefaultProgram(path))) return { noProgram: true }

    const result = await shell.openPath(path)
    if (result) return { error: result }
  })
  handle("get-path", (name) => {
    if (!ALLOWED_PATHS.includes(name)) return { error: "EINVAL" }
    return { path: toPosix(app.getPath(name)) }
  })
  handle("move", async (oldPath, destDir, copy = false) => {
    if (isDriveRoot(oldPath)) return { error: "EPERM" }
    const newPath = join(destDir, basename(oldPath))
    if (await exists(newPath)) return { error: "EEXIST" }

    if (!copy) {
      try {
        await fs.rename(oldPath, newPath)
        refreshIndex(dirname(oldPath))
        refreshIndex(dirname(newPath))
        return
      } catch (err) {
        if (err.code !== "EXDEV") throw err
      }
    }

    await fs.cp(oldPath, newPath, { recursive: true, force: false, errorOnExist: true })
    if (!copy) await fs.rm(oldPath, { recursive: true })
  })
  handle("extract-archive", async (path, { force = false } = {}) => {
    const zipFile = await openPromise(path, { autoClose: false })
    try {
      if (zipFile.entryCount > EXTRACT_LIMITS.maxEntries) return { error: "EXIPENTRIES" }

      const entries = []
      let total = 0
      let compressed = 0
      for await (const entry of zipFile.eachEntry()) {
        total += entry.uncompressedSize
        compressed += entry.compressedSize
        entries.push(entry)
      }
      if (!force) {
        const ratio = compressed > 0 ? total / compressed : 0
        if (total > EXTRACT_LIMITS.maxTotalBytes)
          return { confirm: `This archive extracts to ${(total / 1024 ** 3).toFixed(1)}GB!` }

        if (ratio > EXTRACT_LIMITS.maxRatio)
          return {
            confirm: `This archive is uncompressed ${Math.round(ratio)}:1 which is typical of zip bombs!`
          }
      }

      const { bavail, bsize } = await fs.statfs(dirname(path))
      if (total > bavail * bsize) return { error: "ENOSPC" }

      const base = join(dirname(path), basename(path, extname(path)))
      let destDir
      for (let i = 1; ; i++) {
        destDir = i === 1 ? base : `${base} (${i})`
        try {
          await fs.mkdir(destDir)
          break
        } catch (err) {
          if (err.code !== "EEXIST") throw err
        }
      }
      for (const entry of entries) {
        const outPath = resolve(destDir, entry.fileName)
        if (!outPath.startsWith(resolve(destDir) + sep)) continue

        if (entry.fileName.endsWith("/")) {
          await fs.mkdir(outPath, { recursive: true })
          continue
        }
        await fs.mkdir(dirname(outPath), { recursive: true })
        const readStream = await zipFile.openReadStreamPromise(entry)
        await pipeline(readStream, createWriteStream(outPath))
      }
    } finally {
      zipFile.close()
    }

    refreshIndex(dirname(path))
  })
  handle("create-archive", async (paths, destZip) => {
    destZip = await getUniquePath(destZip)

    const archive = new ZipArchive({ zlib: { level: 6 } })
    const done = pipeline(archive, createWriteStream(destZip))

    try {
      for (const p of paths) {
        if ((await fs.stat(p)).isDirectory()) archive.directory(p, basename(p))
        else archive.file(p, { name: basename(p) })
      }

      await archive.finalize()

      await done
    } catch (err) {
      await fs.rm(destZip, { force: true })
      throw err
    }

    refreshIndex(dirname(paths[0]))
  })
  handle("list-drives", async () => {
    if (process.platform === "linux") {
      const output = await execFileAsync("findmnt", [
        "--json",
        "--real",
        "--list",
        "-o",
        "TARGET,SOURCE,FSTYPE,LABEL,SIZE"
      ])
      const mntList = JSON.parse(output.stdout).filesystems

      return mntList
        .map((element) => (isValidDrive(element) ? element : null))
        .filter((element) => element != null)
    } else if (process.platform === "win32") {
      const drives = await listDrives()
      return drives.map((element) => ({ target: element.name }))
    }
  })
  handle("exists", async (path) => {
    const result = await exists(path)
    return result ? true : { error: "ENOENT" }
  })
  handle("load-config", async (name) => {
    try {
      return JSON.parse(await fs.readFile(configPath(name), "utf8"))
    } catch {
      return {}
    }
  })
  handle("save-config", async (name, data) => {
    const path = configPath(name)
    const tmp = `${path}.tmp`
    await fs.writeFile(tmp, JSON.stringify(data, null, 2))
    await fs.rename(tmp, path)
  })

  ipcMain.on("start-drag", (event, paths, dragImage) => {
    if (!Array.isArray(paths) || paths.length === 0) return
    if (!paths.every((p) => typeof p === "string" && isAbsolute(p))) return

    dragIcon ??= nativeImage.createFromPath(icon).resize({ width: 32 })

    let image = dragIcon
    const data = dragImage?.data
    if (typeof data === "string" && data.startsWith(PNG_DATA_URL) && data.length < 500_000) {
      const scaleFactor = Math.min(Math.max(Number(dragImage.scale) || 1, 1), 4)
      const buffer = Buffer.from(data.slice(PNG_DATA_URL.length), "base64")
      const custom = nativeImage.createFromBuffer(buffer, { scaleFactor })
      if (!custom.isEmpty()) image = custom
    }

    const files = paths.map((p) => resolve(p))
    event.sender.startDrag({ file: files[0], files, icon: image })
  })
  ipcMain.on("set-watched-dirs", (e, dirs) => setWatchedDirs(e.sender, dirs))
  ipcMain.handle("search", async (e, id, dir, term) => {
    const sender = e.sender
    activeSearch.set(sender.id, id)
    const stale = () => sender.isDestroyed() || activeSearch.get(sender.id) !== id
    const needle = term.toLowerCase()

    let level = [dir]
    for (let depth = 0; depth < 100 && level.length; depth++) {
      const next = []
      for (const path of level) {
        if (stale()) return
        if (isIndexed(path)) {
          const entries = await queryIndex(path, term)
          if (stale()) return
          if (entries.length) sender.send("search-results", { id, entries })
          continue
        }

        let entries
        try {
          entries = await readDir(path)
        } catch {
          continue
        }

        const matches = entries.filter((en) => en.name.toLowerCase().includes(needle))
        if (matches.length) sender.send("search-results", { id, entries: matches })
        for (const en of entries) if (en.isDirectory) next.push(en.path)
      }
      level = next
    }

    if (!stale()) sender.send("search-results", { id, entries: [], done: true })
  })
  handle("list-themes", async () => ({ themes: await listThemes() }))
  handle("list-apps", async (path) => {
    if (process.platform !== "linux") return { apps: [], native: true }

    const apps = await appsForFile(path)
    return { apps: apps.map(({ id, Name }) => ({ id, name: Name })) }
  })
  handle("open-with", async (path, appId) => {
    if (process.platform === "win32") {
      spawn("rundll32.exe", ["shell32.dll,OpenAs_RunDLL", path.replaceAll("/", "\\")], {
        detached: true,
        stdio: "ignore"
      }).unref()
      return
    }

    if (process.platform === "darwin") {
      const pick = await dialog.showOpenDialog({
        defaultPath: "/Applications",
        properties: ["openFile"],
        filters: [{ name: "Apps", extensions: ["app"] }]
      })
      if (pick.canceled) return
      await execFileAsync("open", ["-a", pick.filePaths[0], path])
      return
    }

    const match = (await appsForFile(path)).find((a) => a.id === appId)
    if (!match) return { error: "EINVAL" }
    spawn("gio", ["launch", match.file, path], { detached: true, stdio: "ignore" }).unref()
  })
  handle("set-window-title", (title) => getMainWindow().setTitle(title))
  handle("get-unique-path", async (path) => toPosix(await getUniquePath(path)))
}
