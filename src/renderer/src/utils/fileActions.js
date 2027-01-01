import { showToast, errorMessage } from "./toast.js"
import { confirm } from "./confirmation.js"

export async function deleteFile(paths, refresh, confirmDelete = true) {
  if (confirmDelete) {
    const ok = await confirm(`Delete ${paths.length} item(s)?`, { confirmText: "Delete" })
    if (!ok) return
  }

  await Promise.all(
    paths.map(async (item) => {
      const result = await window.api.deleteFile(item)
      if (result.error) showToast("Couldn't delete", errorMessage(result.error), "error")
    })
  )
  refresh()
}
export async function createFolder(dir, refresh) {
  const result = await window.api.createFolder(dir)
  if (result.error) {
    showToast("Couldn't create folder", errorMessage(result.error), "error")
    return null
  }

  refresh()
  return result.path
}
export async function rename(path, newPath, refresh, { force = false, onConflict } = {}) {
  const result = await window.api.rename(path, newPath, force)
  if (result.error) {
    if (result.error === "EEXIST" && onConflict) onConflict()
    else showToast("Couldn't rename", errorMessage(result.error), "error")
    return false
  }
  refresh()
  return true
}
export async function openFile(path) {
  let result = await window.api.openFile(path)

  if (result.needsConfirm) {
    const ok = await confirm(
      `${result.path}\n\nThis file can run code on your computer. Only run it if you trust where it came from.`,
      { title: `Run "${result.name}"?`, confirmText: "Run", cancelText: "Cancel" }
    )
    if (!ok) return
    result = await window.api.openFile(path, result.token)
    if (result.needsConfirm) {
      showToast("File changed", "The file changed after you confirmed, so it wasn't opened.")
      return
    }
  }

  if (result.noProgram) {
    showToast("No default app", "No program is set to open this file type", "warning")
  } else if (result.error) {
    showToast("Couldn't open file", result.error, "error")
  }
}
export async function moveFiles(selectedIds, targetPath, copy, refresh) {
  await Promise.all(
    selectedIds.map(async (item) => {
      if (item !== targetPath) {
        const result = await window.api.move(item, targetPath, copy)
        if (result.error)
          showToast(`Couldn't ${copy ? "copy" : "move"} file`, errorMessage(result.error), "error")
      }
    })
  )
  refresh()
}
