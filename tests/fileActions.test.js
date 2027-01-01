import { beforeEach, describe, expect, it, vi } from "vitest"
import { deferred, mockApi } from "./helpers.js"
import { showToast } from "../src/renderer/src/utils/toast.js"
import { confirm } from "../src/renderer/src/utils/confirmation.js"
import {
  createFolder,
  deleteFile,
  moveFiles,
  openFile,
  rename
} from "../src/renderer/src/utils/fileActions.js"

vi.mock("../src/renderer/src/utils/toast.js", async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn()
}))
vi.mock("../src/renderer/src/utils/confirmation.js", () => ({
  confirm: vi.fn(async () => true)
}))

let api, refresh
beforeEach(() => {
  api = mockApi()
  refresh = vi.fn()
  vi.mocked(showToast).mockClear()
})

describe("deleteFile", () => {
  it("deletes every path and refreshes once", async () => {
    await deleteFile(["/a", "/b"], refresh)
    expect(api.deleteFile.mock.calls).toEqual([["/a"], ["/b"]])
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(showToast).not.toHaveBeenCalled()
  })

  it("shows a toast per failure", async () => {
    api.deleteFile.mockImplementation(async (p) => (p === "/b" ? { error: "EACCES" } : {}))
    await deleteFile(["/a", "/b"], refresh)
    expect(showToast).toHaveBeenCalledWith("Couldn't delete", "Permission denied", "error")
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("deletes nothing when the confirmation is declined", async () => {
    vi.mocked(confirm).mockResolvedValueOnce(false)
    await deleteFile(["/a", "/b"], refresh)
    expect(api.deleteFile).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("deletes without asking when confirmation is turned off", async () => {
    vi.mocked(confirm).mockClear()
    await deleteFile(["/a", "/b"], refresh, false)
    expect(confirm).not.toHaveBeenCalled()
    expect(api.deleteFile.mock.calls).toEqual([["/a"], ["/b"]])
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe("createFolder", () => {
  it("returns the new path and refreshes", async () => {
    expect(await createFolder("/home", refresh)).toBe("/home/New Folder")
    expect(refresh).toHaveBeenCalled()
  })

  it("returns null and toasts on error", async () => {
    api.createFolder.mockResolvedValue({ error: "EACCES" })
    expect(await createFolder("/root", refresh)).toBeNull()
    expect(refresh).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith("Couldn't create folder", "Permission denied", "error")
  })
})

describe("rename", () => {
  it("returns true and refreshes on success", async () => {
    expect(await rename("/a", "/b", refresh)).toBe(true)
    expect(api.rename).toHaveBeenCalledWith("/a", "/b", false)
    expect(refresh).toHaveBeenCalled()
  })

  it("returns false and toasts on error", async () => {
    api.rename.mockResolvedValue({ error: "EEXIST" })
    expect(await rename("/a", "/b", refresh)).toBe(false)
    expect(refresh).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith(
      "Couldn't rename",
      "A file or folder with that name already exists",
      "error"
    )
  })
})

describe("openFile", () => {
  it("does nothing visible on success", async () => {
    await openFile("/a.txt")
    expect(showToast).not.toHaveBeenCalled()
  })

  it("warns when there is no default program", async () => {
    api.openFile.mockResolvedValue({ noProgram: true })
    await openFile("/a.xyz")
    expect(showToast).toHaveBeenCalledWith(
      "No default app",
      "No program is set to open this file type",
      "warning"
    )
  })

  it("shows the error string from openPath", async () => {
    api.openFile.mockResolvedValue({ error: "Failed to open" })
    await openFile("/a.txt")
    expect(showToast).toHaveBeenCalledWith("Couldn't open file", "Failed to open", "error")
  })

  it("only passes the path on the first call", async () => {
    await openFile("/a.txt")
    expect(api.openFile.mock.calls).toEqual([["/a.txt"]])
  })

  describe("when main asks for confirmation", () => {
    const needsConfirm = {
      needsConfirm: true,
      token: "t1",
      name: "photo<U+202E>gpj.exe",
      path: "/dl/photo<U+202E>gpj.exe"
    }

    beforeEach(() => {
      vi.mocked(confirm).mockClear()
      api.openFile.mockResolvedValueOnce(needsConfirm)
    })

    it("asks with the custom modal, using the visible name and path from main", async () => {
      await openFile("/dl/photo\u202Egpj.exe")
      expect(confirm).toHaveBeenCalledWith(
        expect.stringContaining("/dl/photo<U+202E>gpj.exe"),
        expect.objectContaining({
          title: 'Run "photo<U+202E>gpj.exe"?',
          confirmText: "Run",
          cancelText: "Cancel"
        })
      )
    })

    it("opens again with the token when the user picks Run", async () => {
      vi.mocked(confirm).mockResolvedValueOnce(true)
      await openFile("/dl/photo\u202Egpj.exe")
      expect(api.openFile.mock.calls).toEqual([
        ["/dl/photo\u202Egpj.exe"],
        ["/dl/photo\u202Egpj.exe", "t1"]
      ])
      expect(showToast).not.toHaveBeenCalled()
    })

    it("tells the user and stops when main rejects the token", async () => {
      vi.mocked(confirm).mockResolvedValueOnce(true)
      api.openFile.mockResolvedValueOnce({ ...needsConfirm, token: "t2" })
      await openFile("/dl/run.sh")
      expect(api.openFile).toHaveBeenCalledTimes(2)
      expect(confirm).toHaveBeenCalledOnce()
      expect(showToast).toHaveBeenCalledWith("File changed", expect.any(String))
    })

    it("does not open again and shows nothing when the user cancels", async () => {
      vi.mocked(confirm).mockResolvedValueOnce(false)
      await openFile("/dl/photo\u202Egpj.exe")
      expect(api.openFile).toHaveBeenCalledOnce()
      expect(showToast).not.toHaveBeenCalled()
    })

    it("reports a missing default program after confirming", async () => {
      vi.mocked(confirm).mockResolvedValueOnce(true)
      api.openFile.mockResolvedValueOnce({ noProgram: true })
      await openFile("/dl/run.sh")
      expect(showToast).toHaveBeenCalledWith(
        "No default app",
        "No program is set to open this file type",
        "warning"
      )
    })

    it("reports an openPath error after confirming", async () => {
      vi.mocked(confirm).mockResolvedValueOnce(true)
      api.openFile.mockResolvedValueOnce({ error: "Failed to open" })
      await openFile("/dl/run.sh")
      expect(showToast).toHaveBeenCalledWith("Couldn't open file", "Failed to open", "error")
    })
  })
})

describe("rename conflicts", () => {
  it("passes force on", async () => {
    await rename("/a", "/b", refresh, { force: true })
    expect(api.rename).toHaveBeenCalledWith("/a", "/b", true)
  })

  it("reports a taken name to onConflict instead of a toast", async () => {
    const onConflict = vi.fn()
    api.rename.mockResolvedValue({ error: "EEXIST" })
    expect(await rename("/a", "/b", refresh, { onConflict })).toBe(false)
    expect(onConflict).toHaveBeenCalledTimes(1)
    expect(showToast).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it("toasts other errors without calling onConflict", async () => {
    const onConflict = vi.fn()
    api.rename.mockResolvedValue({ error: "EACCES" })
    expect(await rename("/a", "/b", refresh, { onConflict })).toBe(false)
    expect(onConflict).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith("Couldn't rename", "Permission denied", "error")
  })

  it("does not call onConflict on success", async () => {
    const onConflict = vi.fn()
    expect(await rename("/a", "/b", refresh, { onConflict })).toBe(true)
    expect(onConflict).not.toHaveBeenCalled()
  })
})

describe("moveFiles", () => {
  it("moves every file except the target itself", async () => {
    await moveFiles(["/a", "/dir", "/b"], "/dir", false, refresh)
    expect(api.move.mock.calls).toEqual([
      ["/a", "/dir", false],
      ["/b", "/dir", false]
    ])
  })

  it("refreshes only after all moves finished", async () => {
    const slow = deferred()
    api.move.mockReturnValue(slow.promise)
    const done = moveFiles(["/a"], "/dir", false, refresh)
    await Promise.resolve()
    expect(refresh).not.toHaveBeenCalled()
    slow.resolve({ success: true })
    await done
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("uses copy wording in errors", async () => {
    api.move.mockResolvedValue({ error: "EEXIST" })
    await moveFiles(["/a"], "/dir", true, refresh)
    expect(showToast).toHaveBeenCalledWith(
      "Couldn't copy file",
      "A file or folder with that name already exists",
      "error"
    )
  })
})
