const UNITS = ["Bytes", "KB", "MB", "GB", "TB"]
const STAT_KEYS = new Set(["size", "modified"])
const nullsLast = (x, y, cmp) => (x == null) - (y == null) || (x == null ? 0 : cmp())
const COMPARE = {
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
  size: (a, b) => a.size - b.size,
  modified: (a, b) => a.lastModified - b.lastModified,
  type: (a, b) => fileTypeLabel(a).localeCompare(fileTypeLabel(b)) || COMPARE.name(a, b)
}
const VALUE = { size: (f) => f.size, modified: (f) => f.lastModified }

export function bytesToReadable(bytes) {
  let size = bytes
  let unit = 0

  while (size >= 1000 && unit < UNITS.length - 1) {
    size /= 1000
    unit++
  }
  return `${unit === 0 ? size : size.toFixed(1)} ${UNITS[unit]}`
}

export function sortFiles(files, { key, desc }, foldersOnTop) {
  const k = STAT_KEYS.has(key) && files.some((f) => f.pending) ? "name" : key
  const cmp = (a, b) => (desc ? COMPARE[k](b, a) : COMPARE[k](a, b))
  return files.toSorted(
    (a, b) =>
      (foldersOnTop && b.isDirectory - a.isDirectory) ||
      (VALUE[k] ? nullsLast(VALUE[k](a), VALUE[k](b), () => cmp(a, b)) : cmp(a, b))
  )
}
export function visibleFiles(files, showDotFiles) {
  return showDotFiles ? files : files.filter((f) => !f.name.startsWith("."))
}
export function getFileExtension(path) {
  if (!path) return ""
  const name = path.slice(path.lastIndexOf("/") + 1)
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ""
}
export function fileTypeLabel(file) {
  if (file.isDirectory) return "Folder"
  const ext = getFileExtension(file.name)
  return ext ? ext.toUpperCase() : "File"
}
export function getPermissionString(mode) {
  const type = (mode & 0o170000) === 0o40000 ? "d" : (mode & 0o170000) === 0o120000 ? "l" : "-"
  const chars = "rwxrwxrwx"
  let perms = ""
  for (let i = 0; i < 9; i++) {
    perms += mode & (1 << (8 - i)) ? chars[i] : "-"
  }

  return type + perms
}
export function isExcluded(file, typeExclusions) {
  const ext = getFileExtension(file.name)
  if (file.isDirectory || !ext) return false
  return typeExclusions.some((te) => te.toLowerCase() === `.${ext}`)
}
