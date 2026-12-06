import trackPointer from "./pointer.js"
import { moveFiles } from "./fileActions.js"
import { IS_WIN, getCurrentDirName, normalizePath, removeLastPathElement } from "./paths.js"
import { makeDragIcon } from "./dragIcon.js"

let dropRow = null

function highlight(row) {
  if (dropRow === row) return

  dropRow?.classList.remove("drop-target")
  row?.classList.add("drop-target")
  dropRow = row
}
function dropDir(e, { getPath, activeTab }) {
  const dir = getPath(activeTab)
  if (IS_WIN && dir === "/") return null

  const row = e.target.closest?.(".file")
  if (row?.dataset.isDirectory === "true") return { path: row.dataset.id, row }
  return { path: dir, row: null }
}

export function onFileDragStart(e, statesRef) {
  if (e.target.closest?.("input")) return
  e.preventDefault()

  const { getPath, activeTab, setSelectedFiles } = statesRef.current

  if (IS_WIN && getPath(activeTab) === "/") return

  const row = e.target.closest(".file")
  if (!row) return

  let paths
  if (row.classList.contains("selected")) {
    paths = [...document.querySelectorAll(".tab-list .file.selected")].map((el) => el.dataset.id)
  } else {
    paths = [row.dataset.id]
    setSelectedFiles(paths)
  }

  return makeDragIcon(row.querySelector("svg"), paths.length, getCurrentDirName(row.dataset.id))
    .then((image) => window.api.startDrag(paths, image))
    .catch(() => window.api.startDrag(paths))
}
export function onFileDragOver(e, statesRef) {
  if (!e.dataTransfer.types.includes("Files")) return

  const target = dropDir(e, statesRef.current)
  if (!target) return

  e.preventDefault()
  e.dataTransfer.dropEffect = e.ctrlKey ? "copy" : "move"
  highlight(target.row)
}
export async function onFileDragLeave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) highlight(null)
}
export async function onFileDrop(e, statesRef) {
  highlight(null)

  const target = dropDir(e, statesRef.current)
  if (!target) return

  e.preventDefault()

  const paths = [...e.dataTransfer.files]
    .map((f) => normalizePath(window.api.getPathForFile(f)))
    .filter((p) => p && removeLastPathElement(p) !== target.path)

  if (paths.length) await moveFiles(paths, target.path, e.ctrlKey, statesRef.current.refresh)
}

export function startDrag(e, boxElement, setSelectedFiles) {
  if (e.button != 0) return

  const startX = e.clientX
  const startY = e.clientY
  let box = { x: startX, y: startY, width: 0, height: 0 }

  trackPointer(onMouseMove, onMouseUp)

  function onMouseMove(moveEvent) {
    const currentX = moveEvent.clientX
    const currentY = moveEvent.clientY

    box = {
      x: Math.min(startX, currentX),
      y: Math.min(startY, currentY),
      width: Math.abs(currentX - startX),
      height: Math.abs(currentY - startY)
    }
    Object.assign(boxElement.style, {
      display: "block",
      left: box.x + "px",
      top: box.y + "px",
      width: box.width + "px",
      height: box.height + "px"
    })
  }
  function onMouseUp() {
    setSelectedFiles(getElementsInBox(box, ".file").map((el) => el.dataset.id))
    boxElement.style.display = "none"
  }
}
function getElementsInBox(box, selector) {
  return [...document.querySelectorAll(selector)].filter((el) => {
    const r = el.getBoundingClientRect()
    return (
      r.left < box.x + box.width &&
      r.right > box.x &&
      r.top < box.y + box.height &&
      r.bottom > box.y
    )
  })
}
