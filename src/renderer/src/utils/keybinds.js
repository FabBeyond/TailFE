import { removeLastPathElement, concatPath } from "./paths"
import { createFolder, deleteFile, moveFiles, openFile } from "./fileActions"
import { answerConfirmation, getConfirmation } from "./confirmation"
import { moveFocusWithin } from "./focusNav"

let typedChars = ""
const pick = (map, keys) => Object.fromEntries(keys.map((k) => [k, map[k]]))
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph"])

const NORMAL_KEYS = {
  i: ({ setCurMode }) => setCurMode("insert"),
  v: ({ setCurMode, resetVisual }) => {
    resetVisual()
    setCurMode("visual")
  },
  I: ({ setPathWriting }) => setPathWriting(true),
  ",": ({ updateSetting }) => updateSetting("mainZoom", (prev) => prev - 2),
  ".": ({ updateSetting }) => updateSetting("mainZoom", (prev) => prev + 2),
  "<": ({ moveInHistory, activeTab }) => moveInHistory(activeTab, -1),
  ">": ({ moveInHistory, activeTab }) => moveInHistory(activeTab, 1),
  j: (states) => states.moveCursor(1),
  k: (states) => states.moveCursor(-1),
  gg: (states) => states.moveCursor(-Infinity),
  G: (states) => states.moveCursor(Infinity),
  gt: (states) => states.addTab(),
  gT: (states) => {
    const oldActive = states.activeTab
    const neighbourId =
      states.getNeighbourID(states.activeTab, -1) ?? states.getNeighbourID(states.activeTab, 1)
    if (neighbourId == null) return

    states.setActiveTab(neighbourId)
    states.removeTab(oldActive)
  },
  dd: (states) => {
    const targets = states.getTargets()
    if (targets.length === 0) return

    deleteFile(targets, states.refresh, states.showDeleteConfirmation)
  },
  H: (states) => {
    const neighbourId = states.getNeighbourID(states.activeTab, -1)

    if (!neighbourId) return
    states.setActiveTab(neighbourId)
  },
  L: (states) => {
    const neighbourId = states.getNeighbourID(states.activeTab, 1)

    if (!neighbourId) return
    states.setActiveTab(neighbourId)
  },
  a: async (states) => {
    const { getPath, activeTab, refresh, setSelectedFiles, setRenaming } = states
    const path = await createFolder(getPath(activeTab), refresh)
    if (path) {
      setSelectedFiles([path])
      setRenaming(true)
    }
  },
  h: (states) => {
    const { navigate, activeTab, getPath } = states
    navigate(activeTab, removeLastPathElement(getPath(activeTab)))
    states.setCurMode("normal")
  },
  l: async (states) => {
    const { getTargets, getSelectedEntry, activeTab, navigate, showExecutionConfirmation } = states
    const target = getTargets()

    const path = target[0]
    const entry = getSelectedEntry(activeTab, path)
    if (!entry) return

    if (entry.isDirectory) navigate(activeTab, path)
    else await openFile(path, showExecutionConfirmation && entry.needsExecWarning)

    states.setCurMode("normal")
  },
  gp: (states) => {
    const path = states.getTargets()[0]
    if (!path) return

    states.setOverlay({ type: "properties", path: path })
  },
  gc: (states) => {
    const { getTargets, getSelectedEntry, activeTab, setMenu } = states
    const targets = getTargets()
    if (!targets.length) return
    const target = targets[0]

    const entry = getSelectedEntry(activeTab, target)
    const domEntry = document.querySelector(`.file[data-id="${CSS.escape(target)}"]`)

    setMenu({
      x: domEntry.getBoundingClientRect().left,
      y: domEntry.getBoundingClientRect().top,
      type: "file",
      target: target,
      isDirectory: entry.isDirectory
    })
  },
  gs: (states) => states.setOverlay({ type: "settings" }),
  y: (states) => {
    const target = states.getTargets()
    if (target.length === 0) return

    states.clipboard.current = target
  },
  p: (states) => {
    if (states.clipboard.current.length === 0) return
    console.log(states.clipboard.current)

    moveFiles(states.clipboard.current, states.getPath(states.activeTab), true, states.refresh)
  },
  "?": (states) => states.setOverlay({ type: "keybinds" })

  // agt: (states) => {
  //   const { getSelectedEntry, activeTab, selectedFiles, addTab, getPath } = states
  //
  //   const entry = getSelectedEntry(activeTab, selectedFiles[0])
  //   if (!entry.isDirectory) return
  //
  //   addTab(concatPath(getPath(activeTab), entry.name))
  // },
  // Agt: (states) => {
  //   const { getSelectedEntry, activeTab, selectedFiles, addTab, getPath, setActiveTab } = states
  //
  //   const entry = getSelectedEntry(activeTab, selectedFiles[0])
  //   if (!entry.isDirectory) return
  //
  //   const newId = addTab(concatPath(getPath(activeTab), entry.name))
  //   setActiveTab(newId)
  // }
}

const NORMAL_NAMED_KEYS = {
  F2: ({ getTargets, setRenaming, setSelectedFiles, selectedFiles }) => {
    if (getTargets().length === 1) {
      if (!selectedFiles.length) setSelectedFiles(getTargets())
      setRenaming(true)
    }
  },
  Enter: async ({ navigate, activeTab, getSelectedEntry, getTargets }) => {
    const path = getTargets()[0]
    const entry = getSelectedEntry(activeTab, path)
    if (!entry) return

    if (entry.isDirectory) navigate(activeTab, path)
    else await openFile(path)
  },
  Escape: (states) => states.setSelectedFiles([])
}

const INSERT_KEYS = {
  Escape: ({ setCurMode, setKdbSearchLet }) => {
    setCurMode("normal")
    setKdbSearchLet("")
  },
  Backspace: ({ kbdSearchLet, setKdbSearchLet }) => setKdbSearchLet(kbdSearchLet.slice(0, -1)),
  Enter: ({ kbdSearchLet, setKdbSearchLet, setCurMode, activeTab, getPath, navigate }) => {
    if (kbdSearchLet === "") return

    let newPath = getPath(activeTab)
    if (/^\.+$/.test(kbdSearchLet)) {
      for (let i = 0; i < kbdSearchLet.length; i++) {
        newPath = removeLastPathElement(newPath)
      }
    } else {
      newPath = concatPath(newPath, kbdSearchLet)
      setCurMode("normal")
    }
    navigate(activeTab, newPath)
    setKdbSearchLet("")
  }
}

const VISUAL_KEYS = {
  ...pick(NORMAL_KEYS, [",", ".", "dd", "gp", "gc", "gs"]),
  v: ({ setCurMode }) => setCurMode("normal"),
  j: (states) => states.expandSelection(1),
  k: (states) => states.expandSelection(-1),
  d: (states) => {
    const target = states.getTargets()
    if (target.length === 0) return

    deleteFile(target, states.refresh, states.showDeleteConfirmation)
    states.setCurMode("normal")
  },
  G: (states) => states.expandSelection(Infinity),
  gg: (states) => states.expandSelection(-Infinity)
}

const VISUAL_NAMED_KEYS = {
  ...pick(NORMAL_NAMED_KEYS, ["F2"]),
  Escape: ({ setCurMode }) => setCurMode("normal")
}

function runSequence(e, states, keymap) {
  typedChars += e.key
  const action = keymap[typedChars]
  if (action) {
    e.preventDefault()
    typedChars = ""
    action(states)
  } else if (!Object.keys(keymap).some((k) => k.startsWith(typedChars))) {
    typedChars = ""
    if (keymap[e.key]) {
      e.preventDefault()
      keymap[e.key](states)
    }
  }
}
const OVERLAY_EL = {
  properties: ".properties-container",
  settings: ".settings",
  searchresults: ".search-results",
  keybinds: ".keybinds-list"
}
function handleOverlay(e, { overlay, setOverlay, setMenu, menu }) {
  const top = getConfirmation()
    ? { close: answerConfirmation, el: ".confirmation" }
    : menu
      ? { close: () => setMenu(null), el: ".context-menu" }
      : overlay
        ? { close: () => setOverlay(null), el: OVERLAY_EL[overlay.type] }
        : null

  if (!top) return

  const FOCUS_KEYS = { h: -1, k: -1, l: 1, j: 1 }
  if (e.key === "Escape") {
    e.preventDefault()
    top.close(false)
  } else if (e.key in FOCUS_KEYS) {
    e.preventDefault()
    moveFocusWithin(document.querySelector(top.el), FOCUS_KEYS[e.key])
  }

  return true
}

export function handleKeybinds(e, states) {
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return
  if (handleOverlay(e, states)) {
    typedChars = ""
    return
  }
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const { curMode, kbdSearchLet, setKdbSearchLet } = states

  if (curMode === "insert") {
    const action = INSERT_KEYS[e.key]
    if (action) {
      e.preventDefault()
      action(states)
    } else if (e.key.length === 1) setKdbSearchLet(kbdSearchLet + e.key)
    return
  }

  if (MODIFIER_KEYS.has(e.key)) return
  const visual = curMode === "visual"
  if (e.key.length > 1) {
    typedChars = ""
    const action = (visual ? VISUAL_NAMED_KEYS : NORMAL_NAMED_KEYS)[e.key]
    if (action) {
      e.preventDefault()
      action(states)
    }
    return
  }

  runSequence(e, states, visual ? VISUAL_KEYS : NORMAL_KEYS)
}
