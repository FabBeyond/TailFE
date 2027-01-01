// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs/promises"
import os from "node:os"
import { basename, join, sep } from "node:path"
import { execFile } from "node:child_process"
import { crc32 } from "node:zlib"
import { app, shell } from "electron"
import { openPromise } from "yauzl"
import { registerIpcHandlers } from "../src/main/ipc.js"
import { isIndexed, queryIndex } from "../src/main/fileIndex.js"

const handlers = {}
const listeners = {}
vi.mock("electron", () => ({
  app: { getPath: vi.fn(() => "/nonexistent-home") },
  ipcMain: {
    handle: vi.fn((channel, fn) => (handlers[channel] = fn)),
    on: vi.fn((channel, fn) => (listeners[channel] = fn))
  },
  nativeImage: {
    createFromPath: vi.fn(() => ({ resize: () => "app-icon" })),
    createFromBuffer: vi.fn((buffer, options) => ({
      isEmpty: () => buffer.length === 0,
      text: buffer.toString(),
      options
    }))
  },
  shell: { trashItem: vi.fn(async () => {}), openPath: vi.fn(async () => "") }
}))
vi.mock("node:child_process", () => ({ execFile: vi.fn() }))
vi.mock("../src/main/index.js", () => ({ getMainWindow: vi.fn() }))
vi.mock("../src/main/fileIndex.js", () => ({
  isIndexed: vi.fn(() => false),
  queryIndex: vi.fn(async () => []),
  refreshIndex: vi.fn()
}))
vi.mock("yauzl", async (importOriginal) => {
  const yauzl = await importOriginal()
  return { ...yauzl, openPromise: vi.fn(yauzl.openPromise) }
})

const call = (channel, ...args) => handlers[channel]({}, ...args)
const realPlatform = process.platform
const setPlatform = (value) => Object.defineProperty(process, "platform", { value })

let tmp
beforeAll(() => registerIpcHandlers())
beforeEach(async () => {
  tmp = await fs.mkdtemp(join(os.tmpdir(), "tailfe-test-"))
  vi.clearAllMocks()
})
afterEach(async () => {
  setPlatform(realPlatform)
  await fs.rm(tmp, { recursive: true, force: true })
})
afterAll(() => setPlatform(realPlatform))

describe("read-dir", () => {
  it("lists entries with their type and leaves stats pending", async () => {
    await fs.mkdir(join(tmp, "folder"))
    await fs.writeFile(join(tmp, "a.txt"), "hello")

    const entries = await call("read-dir", tmp)
    const byName = Object.fromEntries(entries.map((e) => [e.name, e]))

    expect(byName["folder"]).toMatchObject({ isDirectory: true, symlink: false })
    expect(byName["a.txt"]).toMatchObject({
      isDirectory: false,
      symlink: false,
      size: null,
      lastModified: null,
      pending: true
    })
  })

  it("marks symlinks", async () => {
    await fs.writeFile(join(tmp, "target"), "")
    await fs.symlink(join(tmp, "target"), join(tmp, "link"))
    const entries = await call("read-dir", tmp)
    expect(entries.find((e) => e.name === "link").symlink).toBe(true)
  })

  it("falls back to the dirent type for broken symlinks", async () => {
    await fs.symlink(join(tmp, "missing"), join(tmp, "link"))
    const [entry] = await call("read-dir", tmp)
    expect(entry).toMatchObject({
      name: "link",
      isDirectory: false,
      size: null,
      lastModified: null
    })
  })

  it("returns the error code for a missing folder", async () => {
    expect(await call("read-dir", join(tmp, "nope"))).toEqual({ error: "ENOENT" })
  })

  it("lists drives instead of / on Windows", async () => {
    setPlatform("win32")
    const entries = await call("read-dir", "/")
    expect(Array.isArray(entries)).toBe(true)
    for (const e of entries)
      expect(e).toMatchObject({ name: expect.stringMatching(/^[A-Z]:$/), isDirectory: true })
  })
})

describe("stat-entries", () => {
  it("returns size, date and type for each name in order", async () => {
    await fs.mkdir(join(tmp, "folder"))
    await fs.writeFile(join(tmp, "a.txt"), "hello")

    const [a, folder] = await call("stat-entries", tmp, ["a.txt", "folder"])

    expect(a).toMatchObject({ name: "a.txt", isDirectory: false, size: 5, pending: false })
    expect(a.lastModified).toBeInstanceOf(Date)
    expect(folder).toMatchObject({ name: "folder", isDirectory: true, pending: false })
  })

  it("follows symlinks to their target", async () => {
    await fs.mkdir(join(tmp, "folder"))
    await fs.symlink(join(tmp, "folder"), join(tmp, "link"))
    const [link] = await call("stat-entries", tmp, ["link"])
    expect(link.isDirectory).toBe(true)
  })

  it("returns nulls without a type for missing entries and broken symlinks", async () => {
    await fs.symlink(join(tmp, "missing"), join(tmp, "broken"))
    const entries = await call("stat-entries", tmp, ["broken", "gone"])
    for (const entry of entries) {
      expect(entry).toMatchObject({
        size: null,
        lastModified: null,
        permissionBits: null,
        pending: false
      })
      expect(entry).not.toHaveProperty("isDirectory")
    }
  })

  it("flags executable files and executable extensions", async () => {
    await fs.writeFile(join(tmp, "run"), "")
    await fs.chmod(join(tmp, "run"), 0o755)
    await fs.writeFile(join(tmp, "plain"), "")
    await fs.chmod(join(tmp, "plain"), 0o644)
    await fs.writeFile(join(tmp, "setup.exe"), "")
    await fs.chmod(join(tmp, "setup.exe"), 0o644)

    const [run, plain, exe] = await call("stat-entries", tmp, ["run", "plain", "setup.exe"])

    expect(run).toMatchObject({ needsExecWarning: true, permissionBits: 0o755 })
    expect(plain).toMatchObject({ needsExecWarning: false, permissionBits: 0o644 })
    expect(exe.needsExecWarning).toBe(true)
  })

  it("does not flag folders whose name looks executable", async () => {
    await fs.mkdir(join(tmp, "tools.sh"))
    const [folder] = await call("stat-entries", tmp, ["tools.sh"])
    expect(folder.needsExecWarning).toBe(false)
  })

  it("does not flag folders even with the executable bit", async () => {
    await fs.mkdir(join(tmp, "folder"))
    const [folder] = await call("stat-entries", tmp, ["folder"])
    expect(folder.needsExecWarning).toBe(false)
  })
})

describe("create-folder", () => {
  it("creates New Folder, then numbered ones", async () => {
    expect(await call("create-folder", tmp)).toEqual({ path: join(tmp, "New Folder") })
    expect(await call("create-folder", tmp)).toEqual({ path: join(tmp, "New Folder (2)") })
    expect((await fs.stat(join(tmp, "New Folder (2)"))).isDirectory()).toBe(true)
  })

  it("returns the error for a missing parent", async () => {
    expect(await call("create-folder", join(tmp, "nope"))).toEqual({ error: "ENOENT" })
  })
})

describe("rename", () => {
  it("renames a file", async () => {
    await fs.writeFile(join(tmp, "a"), "")
    expect(await call("rename", join(tmp, "a"), join(tmp, "b"))).toEqual({ success: true })
    await expect(fs.access(join(tmp, "b"))).resolves.toBeUndefined()
  })

  it("refuses to overwrite", async () => {
    await fs.writeFile(join(tmp, "a"), "1")
    await fs.writeFile(join(tmp, "b"), "2")
    expect(await call("rename", join(tmp, "a"), join(tmp, "b"))).toEqual({ error: "EEXIST" })
    expect(await fs.readFile(join(tmp, "b"), "utf8")).toBe("2")
    expect(shell.trashItem).not.toHaveBeenCalled()
  })

  it("refuses to overwrite a broken symlink", async () => {
    await fs.writeFile(join(tmp, "a"), "1")
    await fs.symlink(join(tmp, "missing"), join(tmp, "b"))
    expect(await call("rename", join(tmp, "a"), join(tmp, "b"))).toEqual({ error: "EEXIST" })
  })

  it("refuses to overwrite a different file whose name differs only in case", async () => {
    await fs.writeFile(join(tmp, "Foo"), "1")
    await fs.writeFile(join(tmp, "foo"), "2", { flag: "wx" })
    expect(await call("rename", join(tmp, "Foo"), join(tmp, "foo"))).toEqual({ error: "EEXIST" })
    expect(await fs.readFile(join(tmp, "foo"), "utf8")).toBe("2")
  })

  it("returns the error code for a missing file", async () => {
    expect(await call("rename", join(tmp, "nope"), join(tmp, "b"))).toEqual({ error: "ENOENT" })
  })

  describe("with force", () => {
    const trash = (path) => fs.rename(path, `${path}.trashed`)

    it("trashes the existing file before replacing it", async () => {
      shell.trashItem.mockImplementationOnce(trash)
      await fs.writeFile(join(tmp, "a"), "1")
      await fs.writeFile(join(tmp, "b"), "2")
      expect(await call("rename", join(tmp, "a"), join(tmp, "b"), true)).toEqual({ success: true })
      expect(shell.trashItem).toHaveBeenCalledWith(join(tmp, "b"))
      expect(await fs.readFile(join(tmp, "b"), "utf8")).toBe("1")
      expect(await fs.readFile(join(tmp, "b.trashed"), "utf8")).toBe("2")
    })

    it("replaces a folder that is not empty", async () => {
      shell.trashItem.mockImplementationOnce(trash)
      await fs.writeFile(join(tmp, "a"), "1")
      await fs.mkdir(join(tmp, "b"))
      await fs.writeFile(join(tmp, "b", "inner"), "2")
      expect(await call("rename", join(tmp, "a"), join(tmp, "b"), true)).toEqual({ success: true })
      expect(await fs.readFile(join(tmp, "b"), "utf8")).toBe("1")
    })

    it("leaves both files alone when trashing fails", async () => {
      shell.trashItem.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "EACCES" }))
      await fs.writeFile(join(tmp, "a"), "1")
      await fs.writeFile(join(tmp, "b"), "2")
      expect(await call("rename", join(tmp, "a"), join(tmp, "b"), true)).toEqual({
        error: "EACCES"
      })
      expect(await fs.readFile(join(tmp, "a"), "utf8")).toBe("1")
      expect(await fs.readFile(join(tmp, "b"), "utf8")).toBe("2")
    })

    it("never trashes the file being renamed", async () => {
      await fs.writeFile(join(tmp, "a"), "1")
      expect(await call("rename", join(tmp, "a"), join(tmp, "a"), true)).toEqual({ success: true })
      expect(shell.trashItem).not.toHaveBeenCalled()
      expect(await fs.readFile(join(tmp, "a"), "utf8")).toBe("1")
    })

    it("trashes nothing when the name is free", async () => {
      await fs.writeFile(join(tmp, "a"), "1")
      expect(await call("rename", join(tmp, "a"), join(tmp, "b"), true)).toEqual({ success: true })
      expect(shell.trashItem).not.toHaveBeenCalled()
    })
  })
})

describe("get-unique-path", () => {
  it("returns a free path unchanged", async () => {
    expect(await call("get-unique-path", join(tmp, "a.txt"))).toBe(join(tmp, "a.txt"))
  })

  it("adds the first free number before the extension", async () => {
    await fs.writeFile(join(tmp, "a.txt"), "")
    expect(await call("get-unique-path", join(tmp, "a.txt"))).toBe(join(tmp, "a (1).txt"))
    await fs.writeFile(join(tmp, "a (1).txt"), "")
    expect(await call("get-unique-path", join(tmp, "a.txt"))).toBe(join(tmp, "a (2).txt"))
  })

  it("keeps the leading dot of dotfiles", async () => {
    await fs.writeFile(join(tmp, ".env"), "")
    expect(await call("get-unique-path", join(tmp, ".env"))).toBe(join(tmp, ".env (1)"))
  })

  it("returns forward slashes on Windows", async () => {
    setPlatform("win32")
    expect(await call("get-unique-path", "C:\\nope\\a.txt")).toBe("C:/nope/a.txt")
  })
})

describe("move", () => {
  beforeEach(async () => {
    await fs.mkdir(join(tmp, "dest"))
    await fs.mkdir(join(tmp, "src"))
    await fs.writeFile(join(tmp, "src", "inner.txt"), "x")
  })

  it("moves a folder", async () => {
    expect(await call("move", join(tmp, "src"), join(tmp, "dest"))).toEqual({ success: true })
    await expect(fs.access(join(tmp, "src"))).rejects.toThrow()
    expect(await fs.readFile(join(tmp, "dest", "src", "inner.txt"), "utf8")).toBe("x")
  })

  it("copies recursively and keeps the original", async () => {
    expect(await call("move", join(tmp, "src"), join(tmp, "dest"), true)).toEqual({ success: true })
    await expect(fs.access(join(tmp, "src", "inner.txt"))).resolves.toBeUndefined()
    expect(await fs.readFile(join(tmp, "dest", "src", "inner.txt"), "utf8")).toBe("x")
  })

  it("refuses to overwrite", async () => {
    await fs.mkdir(join(tmp, "dest", "src"))
    expect(await call("move", join(tmp, "src"), join(tmp, "dest"))).toEqual({ error: "EEXIST" })
  })
})

describe("delete-file", () => {
  it("moves the file to the trash", async () => {
    expect(await call("delete-file", "/x/y")).toEqual({ success: true })
    expect(shell.trashItem).toHaveBeenCalledWith("/x/y")
  })

  it("returns the trash error", async () => {
    shell.trashItem.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "EACCES" }))
    expect(await call("delete-file", "/x/y")).toEqual({ error: "EACCES" })
  })
})

describe("drive roots on Windows", () => {
  beforeEach(() => setPlatform("win32"))

  it.each(["C:", "C:/", "C:\\", "d:/"])("refuses to delete, rename or move %s", async (drive) => {
    expect(await call("delete-file", drive)).toEqual({ error: "EPERM" })
    expect(await call("rename", drive, "C:/x")).toEqual({ error: "EPERM" })
    expect(await call("move", drive, "C:/x")).toEqual({ error: "EPERM" })
    expect(shell.trashItem).not.toHaveBeenCalled()
  })

  it("still allows folders on a drive", async () => {
    expect(await call("delete-file", "C:/Users/me/x")).toEqual({ success: true })
  })

  it("does not apply on Linux", async () => {
    setPlatform("linux")
    expect(await call("delete-file", "C:")).toEqual({ success: true })
  })
})

describe("get-path", () => {
  it("rejects names that are not allowed", async () => {
    expect(await call("get-path", "appData")).toEqual({ error: "EINVAL" })
    expect(app.getPath).not.toHaveBeenCalled()
  })

  it("returns the path as is on Linux", async () => {
    app.getPath.mockReturnValue("/home/u/odd\\name")
    expect(await call("get-path", "home")).toEqual({ path: "/home/u/odd\\name" })
  })

  it("uses forward slashes on Windows", async () => {
    setPlatform("win32")
    app.getPath.mockReturnValue("C:\\Users\\me\\Downloads")
    expect(await call("get-path", "downloads")).toEqual({ path: "C:/Users/me/Downloads" })
  })
})

describe("open-file", () => {
  function mockXdg(defaultApp) {
    execFile.mockImplementation((cmd, args, cb) => {
      const stdout = args[1] === "filetype" ? "text/plain\n" : `${defaultApp}\n`
      cb(null, { stdout, stderr: "" })
    })
  }

  it("opens files that have a default program", async () => {
    mockXdg("org.gnome.TextEditor.desktop")
    expect(await call("open-file", "/a.txt")).toEqual({ success: true })
    expect(shell.openPath).toHaveBeenCalledWith("/a.txt")
  })

  it("reports noProgram when there is no default or it is a file manager", async () => {
    mockXdg("")
    expect(await call("open-file", "/a.xyz")).toEqual({ noProgram: true })
    mockXdg("org.gnome.Nautilus.desktop")
    expect(await call("open-file", "/a.xyz")).toEqual({ noProgram: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("reports noProgram when xdg-mime fails", async () => {
    execFile.mockImplementation((cmd, args, cb) => cb(new Error("not found")))
    expect(await call("open-file", "/a.txt")).toEqual({ noProgram: true })
  })

  it.each(["win32", "darwin"])("opens files on %s without xdg-mime", async (platform) => {
    setPlatform(platform)
    execFile.mockImplementation((cmd, args, cb) => cb(new Error("spawn xdg-mime ENOENT")))

    expect(await call("open-file", "/a.txt")).toEqual({ success: true })
    expect(execFile).not.toHaveBeenCalled()
    expect(shell.openPath).toHaveBeenCalledWith("/a.txt")
  })

  it("returns the openPath error string", async () => {
    mockXdg("org.gnome.TextEditor.desktop")
    shell.openPath.mockResolvedValueOnce("Failed to open")
    expect(await call("open-file", "/a.txt")).toEqual({ error: "Failed to open" })
  })
})

describe("open-file exec confirmation", () => {
  beforeEach(() => {
    app.getPath.mockImplementation((p) => (p === "userData" ? tmp : ""))
    execFile.mockImplementation((cmd, args, cb) => {
      const stdout = args[1] === "filetype" ? "text/plain\n" : "org.gnome.TextEditor.desktop\n"
      cb(null, { stdout, stderr: "" })
    })
  })

  async function executable(name = "run.sh") {
    const path = join(tmp, name)
    await fs.writeFile(path, "")
    await fs.chmod(path, 0o755)
    return path
  }

  async function plainFile(name) {
    const path = join(tmp, name)
    await fs.writeFile(path, "")
    await fs.chmod(path, 0o644)
    return path
  }

  it("asks for confirmation instead of opening an executable", async () => {
    const path = await executable()
    expect(await call("open-file", path)).toEqual({
      needsConfirm: true,
      token: expect.any(String),
      name: "run.sh",
      path
    })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("hands out a different token each time", async () => {
    const path = await executable()
    const first = await call("open-file", path)
    const second = await call("open-file", path)
    expect(first.token).not.toBe(second.token)
  })

  it("asks for files with an executable extension", async () => {
    const path = await plainFile("setup.exe")
    expect(await call("open-file", path)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("asks for executable extensions even when the file can't be stat'ed", async () => {
    const path = join(tmp, "missing.exe")
    expect(await call("open-file", path)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("asks for executable extensions on Windows", async () => {
    setPlatform("win32")
    const path = await plainFile("setup.exe")
    expect(await call("open-file", path)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("opens the executable with the token it handed out", async () => {
    const path = await executable()
    const { token } = await call("open-file", path)
    expect(await call("open-file", path, token)).toEqual({ success: true })
    expect(shell.openPath).toHaveBeenCalledWith(path)
  })

  it("accepts a token only once", async () => {
    const path = await executable()
    const { token } = await call("open-file", path)
    await call("open-file", path, token)
    expect(await call("open-file", path, token)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).toHaveBeenCalledOnce()
  })

  it("rejects a token it never handed out", async () => {
    const path = await executable()
    await call("open-file", path)
    expect(await call("open-file", path, "made-up")).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("rejects a token issued for another file", async () => {
    const a = await executable("a.sh")
    const b = await executable("b.sh")
    const { token } = await call("open-file", a)
    expect(await call("open-file", b, token)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("burns the pending token on a wrong attempt", async () => {
    const a = await executable("a.sh")
    const b = await executable("b.sh")
    const { token } = await call("open-file", a)
    await call("open-file", b, token)
    expect(await call("open-file", a, token)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("only keeps the newest token", async () => {
    const a = await executable("a.sh")
    const b = await executable("b.sh")
    const { token: older } = await call("open-file", a)
    await call("open-file", b)
    expect(await call("open-file", a, older)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("rejects the token when the file changed after asking", async () => {
    const path = await executable()
    const { token } = await call("open-file", path)
    await fs.writeFile(path, "changed")
    expect(await call("open-file", path, token)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("rejects the token when the file was replaced after asking", async () => {
    const path = await executable()
    const swap = await executable("swap.sh")
    const { token } = await call("open-file", path)
    await fs.rename(swap, path)
    expect(await call("open-file", path, token)).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("rejects an expired token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      const path = await executable()
      const { token } = await call("open-file", path)
      vi.setSystemTime(Date.now() + 61_000)
      expect(await call("open-file", path, token)).toMatchObject({ needsConfirm: true })
      expect(shell.openPath).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it("accepts a token shortly before it expires", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      const path = await executable()
      const { token } = await call("open-file", path)
      vi.setSystemTime(Date.now() + 59_000)
      expect(await call("open-file", path, token)).toEqual({ success: true })
    } finally {
      vi.useRealTimers()
    }
  })

  it("still reports noProgram for a confirmed executable without a default program", async () => {
    execFile.mockImplementation((cmd, args, cb) => {
      const stdout = args[1] === "filetype" ? "application/x-shellscript\n" : "\n"
      cb(null, { stdout, stderr: "" })
    })
    const path = await executable()
    const { token } = await call("open-file", path)
    expect(await call("open-file", path, token)).toEqual({ noProgram: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })

  it("opens plain files without asking", async () => {
    const path = await plainFile("a.txt")
    expect(await call("open-file", path)).toEqual({ success: true })
    expect(shell.openPath).toHaveBeenCalledWith(path)
  })

  it("does not ask for folders, even with an executable-looking name", async () => {
    const path = join(tmp, "folder.exe")
    await fs.mkdir(path)
    expect(await call("open-file", path)).not.toHaveProperty("needsConfirm")
  })

  it("makes invisible characters visible in the name and path", async () => {
    const path = await executable("photo\u202Egpj.exe")
    const result = await call("open-file", path)
    expect(result.name).toBe("photo<U+202E>gpj.exe")
    expect(result.path).toBe(join(tmp, "photo<U+202E>gpj.exe"))
  })

  it("makes control characters visible in the name", async () => {
    const path = await executable("a\tb.sh")
    expect((await call("open-file", path)).name).toBe("a<U+0009>b.sh")
  })

  it("opens executables directly when the setting is off", async () => {
    await fs.writeFile(
      join(tmp, "settings.json"),
      JSON.stringify({ showExecutionConfirmation: false })
    )
    const path = await executable()
    expect(await call("open-file", path)).toEqual({ success: true })
    expect(shell.openPath).toHaveBeenCalledWith(path)
  })

  it("asks when the settings file doesn't mention the setting", async () => {
    await fs.writeFile(join(tmp, "settings.json"), JSON.stringify({ mainZoom: 16 }))
    expect(await call("open-file", await executable())).toMatchObject({ needsConfirm: true })
  })

  it("asks when there is no settings file", async () => {
    expect(await call("open-file", await executable())).toMatchObject({ needsConfirm: true })
  })

  it("asks when the settings file is unreadable", async () => {
    await fs.writeFile(join(tmp, "settings.json"), "{not json")
    expect(await call("open-file", await executable())).toMatchObject({ needsConfirm: true })
    expect(shell.openPath).not.toHaveBeenCalled()
  })
})

describe.each(["settings", "folder-settings"])("load-config / save-config (%s)", (name) => {
  beforeEach(() => app.getPath.mockImplementation((p) => (p === "userData" ? tmp : "")))

  it("returns {} when there is no file", async () => {
    expect(await call("load-config", name)).toEqual({})
  })

  it("returns {} for a corrupt file", async () => {
    await fs.writeFile(join(tmp, `${name}.json`), "{ not json")
    expect(await call("load-config", name)).toEqual({})
  })

  it("round-trips saved data", async () => {
    const data = { showDotFiles: true, "/home/user": { categorizeDays: true } }
    expect(await call("save-config", name, data)).toEqual({ success: true })
    expect(await call("load-config", name)).toEqual(data)
  })

  it("does not leave the temp file behind", async () => {
    await call("save-config", name, { a: 1 })
    expect(await fs.readdir(tmp)).toEqual([`${name}.json`])
  })
})

describe("config file names", () => {
  beforeEach(() => app.getPath.mockImplementation((p) => (p === "userData" ? tmp : "")))

  it.each(["other", "../settings", "settings.json"])("refuses to save %s", async (name) => {
    expect(await call("save-config", name, { a: 1 })).toHaveProperty("error")
    expect(await fs.readdir(tmp)).toEqual([])
  })

  it("loads {} for an unknown name", async () => {
    expect(await call("load-config", "../settings")).toEqual({})
  })

  it("keeps settings and folder settings in separate files", async () => {
    await call("save-config", "settings", { a: 1 })
    await call("save-config", "folder-settings", { b: 2 })
    expect(await call("load-config", "settings")).toEqual({ a: 1 })
    expect(await call("load-config", "folder-settings")).toEqual({ b: 2 })
  })
})

// Builds an uncompressed ("stored") zip so tests can use names a real zip tool would refuse
function makeZip(entries) {
  const u16 = (n) => Buffer.from([n & 0xff, (n >> 8) & 0xff])
  const u32 = (n) => {
    const b = Buffer.alloc(4)
    b.writeUInt32LE(n >>> 0)
    return b
  }
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, content = ""] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name)
    const data = Buffer.from(content)
    const crc = crc32(data)
    const shared = [u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length)]
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      ...shared,
      u16(nameBuf.length),
      u16(0),
      nameBuf,
      data
    ])
    centrals.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        ...shared,
        u16(nameBuf.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        nameBuf
      ])
    )
    locals.push(local)
    offset += local.length
  }
  const central = Buffer.concat(centrals)
  const count = centrals.length
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(count),
    u16(count),
    u32(central.length),
    u32(offset),
    u16(0)
  ])
  return Buffer.concat([...locals, central, end])
}

describe("extract-archive", () => {
  async function writeZip(entries, name = "photos.zip") {
    const path = join(tmp, name)
    await fs.writeFile(path, makeZip(entries))
    return path
  }

  it("extracts into a folder named after the archive", async () => {
    const zip = await writeZip({ "a.txt": "hello", "b.txt": "world" })
    expect(await call("extract-archive", zip)).toEqual({ success: true })
    expect(await fs.readFile(join(tmp, "photos", "a.txt"), "utf8")).toBe("hello")
    expect(await fs.readFile(join(tmp, "photos", "b.txt"), "utf8")).toBe("world")
  })

  it("keeps the archive", async () => {
    const zip = await writeZip({ "a.txt": "x" })
    await call("extract-archive", zip)
    await expect(fs.access(zip)).resolves.toBeUndefined()
  })

  it("recreates nested folders, with or without folder entries", async () => {
    const zip = await writeZip({
      "docs/": "",
      "docs/readme.md": "# hi",
      "deep/er/still/file.txt": "nested"
    })
    expect(await call("extract-archive", zip)).toEqual({ success: true })
    expect(await fs.readFile(join(tmp, "photos", "docs", "readme.md"), "utf8")).toBe("# hi")
    expect(await fs.readFile(join(tmp, "photos", "deep/er/still/file.txt"), "utf8")).toBe("nested")
    expect((await fs.stat(join(tmp, "photos", "docs"))).isDirectory()).toBe(true)
  })

  it("creates empty folders from folder entries", async () => {
    const zip = await writeZip({ "empty/": "" })
    await call("extract-archive", zip)
    expect((await fs.stat(join(tmp, "photos", "empty"))).isDirectory()).toBe(true)
  })

  it("only strips the last extension from the folder name", async () => {
    const zip = await writeZip({ "a.txt": "x" }, "backup.2024.zip")
    await call("extract-archive", zip)
    expect(await fs.readFile(join(tmp, "backup.2024", "a.txt"), "utf8")).toBe("x")
  })

  it("never writes outside the destination folder (zip slip)", async () => {
    const zip = await writeZip({ "../evil.txt": "pwned", "ok.txt": "fine" })
    const result = await call("extract-archive", zip)
    await expect(fs.access(join(tmp, "evil.txt"))).rejects.toThrow()
    // yauzl rejects ../ names itself, so the whole extraction reports an error
    expect(result.error).toMatch(/invalid relative path/)
  })

  it("closes the archive when it is done", async () => {
    const zip = await writeZip({ "a.txt": "x" })
    const { openPromise: realOpen } = await vi.importActual("yauzl")
    let opened
    vi.mocked(openPromise).mockImplementationOnce(async (...args) => {
      opened = await realOpen(...args)
      vi.spyOn(opened, "close")
      return opened
    })

    await call("extract-archive", zip)
    expect(opened.close).toHaveBeenCalled()
  })

  it("does not overwrite files in an existing folder of the same name", async () => {
    await fs.mkdir(join(tmp, "photos"))
    await fs.writeFile(join(tmp, "photos", "a.txt"), "mine")
    const zip = await writeZip({ "a.txt": "theirs" })

    await call("extract-archive", zip)
    expect(await fs.readFile(join(tmp, "photos", "a.txt"), "utf8")).toBe("mine")
  })

  it("returns an error for a missing archive", async () => {
    expect(await call("extract-archive", join(tmp, "nope.zip"))).toEqual({ error: "ENOENT" })
  })

  it("returns an error for a file that is not a zip", async () => {
    await fs.writeFile(join(tmp, "fake.zip"), "definitely not a zip")
    const result = await call("extract-archive", join(tmp, "fake.zip"))
    expect(result.error).toBeTruthy()
  })
})

describe("create-archive", () => {
  async function zipNames(path) {
    const { openPromise: realOpen } = await vi.importActual("yauzl")
    const zip = await realOpen(path)
    const names = []
    for await (const entry of zip.eachEntry()) names.push(entry.fileName)
    zip.close()
    return names
  }

  it("zips files and folders under their own names", async () => {
    await fs.writeFile(join(tmp, "a.txt"), "hello")
    await fs.mkdir(join(tmp, "docs"))
    await fs.writeFile(join(tmp, "docs", "b.md"), "hi")
    const dest = join(tmp, "out.zip")

    const result = await call("create-archive", [join(tmp, "a.txt"), join(tmp, "docs")], dest)
    expect(result).toEqual({ success: true })
    expect(await zipNames(dest)).toEqual(expect.arrayContaining(["a.txt", "docs/b.md"]))
  })

  it("picks a free name instead of overwriting an existing file", async () => {
    await fs.writeFile(join(tmp, "a.txt"), "hello")
    await fs.writeFile(join(tmp, "out.zip"), "keep")

    const result = await call("create-archive", [join(tmp, "a.txt")], join(tmp, "out.zip"))
    expect(result).toEqual({ success: true })
    expect(await fs.readFile(join(tmp, "out.zip"), "utf8")).toBe("keep")
    expect(await zipNames(join(tmp, "out (1).zip"))).toEqual(["a.txt"])
  })

  it("leaves no partial archive behind when a source is missing", async () => {
    const dest = join(tmp, "out.zip")
    const result = await call("create-archive", [join(tmp, "nope")], dest)
    expect(result).toEqual({ error: "ENOENT" })
    await expect(fs.access(dest)).rejects.toThrow()
  })
})

describe("start-drag", () => {
  const png = (text, scale = 1.5) => ({
    data: "data:image/png;base64," + Buffer.from(text).toString("base64"),
    scale
  })
  const makeEvent = () => ({ sender: { startDrag: vi.fn() } })
  const iconOf = (event) => event.sender.startDrag.mock.calls[0][0].icon

  it("starts a native drag with the renderer's icon", () => {
    const event = makeEvent()
    listeners["start-drag"](event, ["/home/a.txt", "/home/b.txt"], png("icon"))

    expect(event.sender.startDrag).toHaveBeenCalledWith({
      file: "/home/a.txt",
      files: ["/home/a.txt", "/home/b.txt"],
      icon: expect.objectContaining({ text: "icon", options: { scaleFactor: 1.5 } })
    })
  })

  it("keeps the scale factor between 1 and 4", () => {
    for (const [scale, expected] of [
      [10, 4],
      [0.5, 1],
      ["x", 1]
    ]) {
      const event = makeEvent()
      listeners["start-drag"](event, ["/home/a.txt"], png("icon", scale))
      expect(iconOf(event).options).toEqual({ scaleFactor: expected })
    }
  })

  it("falls back to the app icon for anything but a small PNG", () => {
    const tooBig = { data: "data:image/png;base64," + "A".repeat(500_000) }
    for (const image of [undefined, { data: "data:image/svg+xml,<svg/>" }, png(""), tooBig]) {
      const event = makeEvent()
      listeners["start-drag"](event, ["/home/a.txt"], image)
      expect(iconOf(event)).toBe("app-icon")
    }
  })

  it("ignores relative paths and bad input", () => {
    for (const paths of [["../.ssh/id_rsa"], [], "/home/a.txt", [42]]) {
      const event = makeEvent()
      listeners["start-drag"](event, paths, png("icon"))
      expect(event.sender.startDrag).not.toHaveBeenCalled()
    }
  })
})

describe("search", () => {
  let searchId = 0

  const makeSender = () => {
    const messages = []
    return {
      id: 1,
      messages,
      isDestroyed: () => false,
      send: (channel, msg) => messages.push({ channel, ...msg })
    }
  }
  const search = (sender, dir, term, id = ++searchId) => handlers.search({ sender }, id, dir, term)
  const found = (sender) => sender.messages.flatMap((m) => m.entries.map((e) => e.path)).sort()
  const indexed = (path) => ({
    name: basename(path),
    path,
    isDirectory: false,
    symlink: false,
    size: null,
    lastModified: null,
    pending: true
  })
  const deferred = () => {
    let resolve
    const promise = new Promise((r) => (resolve = r))
    return { promise, resolve }
  }

  beforeEach(() => {
    isIndexed.mockImplementation(() => false)
    queryIndex.mockImplementation(async () => [])
  })

  it("finds matches at every depth and ends with a single done message", async () => {
    await fs.mkdir(join(tmp, "a", "b"), { recursive: true })
    await fs.mkdir(join(tmp, "report-dir"))
    await fs.writeFile(join(tmp, "a", "b", "report.txt"), "")
    await fs.writeFile(join(tmp, "other.txt"), "")

    const sender = makeSender()
    await search(sender, tmp, "report")

    expect(found(sender)).toEqual([join(tmp, "a", "b", "report.txt"), join(tmp, "report-dir")])
    expect(sender.messages.every((m) => m.channel === "search-results")).toBe(true)
    expect(sender.messages.filter((m) => m.done)).toHaveLength(1)
    expect(sender.messages.at(-1)).toMatchObject({ entries: [], done: true })
  })

  it("matches names case-insensitively", async () => {
    await fs.writeFile(join(tmp, "README.md"), "")
    const sender = makeSender()
    await search(sender, tmp, "readme")
    expect(found(sender)).toEqual([join(tmp, "README.md")])
  })

  it("answers an indexed folder from the index without reading it", async () => {
    const idx = join(tmp, "idx")
    await fs.mkdir(join(idx, "sub"), { recursive: true })
    await fs.writeFile(join(idx, "disk-only-match.txt"), "")
    await fs.writeFile(join(idx, "sub", "deep-match.txt"), "")
    isIndexed.mockImplementation((p) => p === idx || p.startsWith(idx + sep))
    queryIndex.mockImplementation(async () => [indexed(join(idx, "from-index-match.txt"))])

    const sender = makeSender()
    await search(sender, tmp, "match")

    expect(found(sender)).toEqual([join(idx, "from-index-match.txt")])
    expect(queryIndex).toHaveBeenCalledTimes(1)
    expect(queryIndex).toHaveBeenCalledWith(idx, "match")
  })

  it("still reads folders next to an indexed one from disk", async () => {
    const idx = join(tmp, "idx")
    await fs.mkdir(idx)
    await fs.mkdir(join(tmp, "plain"))
    await fs.writeFile(join(tmp, "plain", "x-match.txt"), "")
    isIndexed.mockImplementation((p) => p === idx)
    queryIndex.mockImplementation(async () => [indexed(join(idx, "y-match.txt"))])

    const sender = makeSender()
    await search(sender, tmp, "match")

    expect(found(sender)).toEqual([join(idx, "y-match.txt"), join(tmp, "plain", "x-match.txt")])
  })

  it("uses only the index when the searched folder itself is indexed", async () => {
    await fs.writeFile(join(tmp, "disk-match.txt"), "")
    isIndexed.mockImplementation(() => true)
    queryIndex.mockImplementation(async () => [indexed(join(tmp, "index-match.txt"))])

    const sender = makeSender()
    await search(sender, tmp, "match")

    expect(queryIndex).toHaveBeenCalledWith(tmp, "match")
    expect(found(sender)).toEqual([join(tmp, "index-match.txt")])
    expect(sender.messages.at(-1)).toMatchObject({ done: true })
  })

  it("lists a matching indexed folder exactly once", async () => {
    const idx = join(tmp, "match-folder")
    await fs.mkdir(idx)
    isIndexed.mockImplementation((p) => p === idx)

    const sender = makeSender()
    await search(sender, tmp, "match")

    expect(found(sender)).toEqual([idx])
  })

  it("sends no empty batch for an indexed folder without matches", async () => {
    isIndexed.mockImplementation(() => true)
    const sender = makeSender()
    await search(sender, tmp, "nothing")
    expect(sender.messages).toEqual([
      { channel: "search-results", id: searchId, entries: [], done: true }
    ])
  })

  it("drops the results of a search replaced while it waited on the index", async () => {
    isIndexed.mockImplementation(() => true)
    const slow = deferred()
    queryIndex.mockImplementationOnce(() => slow.promise)

    const sender = makeSender()
    const firstId = ++searchId
    const first = search(sender, tmp, "old", firstId)
    await search(sender, tmp, "new")
    slow.resolve([indexed(join(tmp, "old-match.txt"))])
    await first

    expect(sender.messages.filter((m) => m.id === firstId)).toEqual([])
    expect(sender.messages.at(-1)).toMatchObject({ id: searchId, done: true })
  })
})
