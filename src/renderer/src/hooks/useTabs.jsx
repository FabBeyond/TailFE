import { createContext, useCallback, useContext, useEffect, useMemo, useState, useRef } from "react"
import { showToast, errorMessage } from "../utils/toast.js"
import { concatPath, normalizePath, removeLastPathElement } from "../utils/paths.js"
import { openFile } from "../utils/fileActions.js"

const TabsContext = createContext(null)
const createInitialTab = (path) => ({
  id: "1",
  path,
  files: [],
  history: [path],
  historyIndex: 0
})
const mergeStats = (files, stats) => {
  if (!Array.isArray(stats)) return files

  const byName = new Map(stats.map((s) => [s.name, s]))
  return files.map((f) => (byName.has(f.name) ? { ...f, ...byName.get(f.name) } : f))
}

export function TabsProvider({ children, startupPath = "/" }) {
  const [initialTab] = useState(() => createInitialTab(normalizePath(startupPath)))
  const [activeTab, setActiveTabState] = useState(initialTab.id)
  const [selectedFiles, setSelectedFiles] = useState([])
  const [tabs, setTabs] = useState([initialTab])
  const [treeVersion, setTreeVersion] = useState(0)
  const loadIds = useRef(new Map())
  const tabsRef = useRef(tabs)
  const visualAnchor = useRef(null)
  const visualDelta = useRef(0)
  const clipboard = useRef([])
  const [cursor, setCursor] = useState(null)
  const cursorRef = useRef(cursor)
  useEffect(() => {
    cursorRef.current = cursor
  }, [cursor])

  const resetVisual = useCallback(() => {
    visualAnchor.current = null
  }, [])

  const loadTab = useCallback(async (id, path, update = (tab) => tab, climb = false) => {
    const loadId = (loadIds.current.get(id) ?? 0) + 1
    loadIds.current.set(id, loadId)

    let loadedPath = path
    let result = await window.api.readDir(path)
    const firstError = result.error
    while (climb && result.error && loadedPath !== "/") {
      loadedPath = removeLastPathElement(loadedPath)
      result = await window.api.readDir(loadedPath)
    }
    if (loadIds.current.get(id) !== loadId) return false

    if (result.error) {
      showToast("Can't open folder", `"${path}" - ${errorMessage(result.error)}`, "error")
      return false
    }
    if (loadedPath !== path) {
      showToast("Folder no longer exists", `"${path}" - ${errorMessage(firstError)}`, "error")
    }

    const statsPromise = window.api.statEntries(
      loadedPath,
      result.map((f) => f.name)
    )
    const early = await Promise.race([statsPromise, new Promise((r) => setTimeout(r, 100))])
    if (loadIds.current.get(id) !== loadId) return false
    const files = early ? mergeStats(result, early) : result

    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== id) return tab
        const next = update(tab, loadedPath)
        return next ? { ...next, path: loadedPath, files } : tab
      })
    )

    if (!early) {
      statsPromise.then((stats) => {
        if (loadIds.current.get(id) !== loadId) return
        setTabs((prev) =>
          prev.map((t) =>
            t.id === id && t.path === loadedPath ? { ...t, files: mergeStats(t.files, stats) } : t
          )
        )
      })
    }

    const existing = new Set(files.map((file) => concatPath(loadedPath, file.name)))
    setSelectedFiles((prev) => {
      const next = prev.filter((p) => removeLastPathElement(p) !== loadedPath || existing.has(p))
      return next.length === prev.length ? prev : next
    })
    return true
  }, [])
  const navigate = useCallback(
    async (id, path) => {
      path = normalizePath(path)

      const ok = await loadTab(id, path, (tab) => {
        if (path === tab.path) return tab
        const history = [...tab.history.slice(0, tab.historyIndex + 1), path]
        return { ...tab, history, historyIndex: history.length - 1 }
      })
      if (ok) {
        setSelectedFiles([])
        setCursor(null)
        resetVisual()
      }
      return ok
    },
    [loadTab, resetVisual]
  )
  const addTab = useCallback(
    (path = startupPath) => {
      const id = crypto.randomUUID()
      setTabs((prev) => [...prev, { id, path, files: [], history: [path], historyIndex: 0 }])
      loadTab(id, path)
      return id
    },
    [loadTab, startupPath]
  )
  const removeTab = useCallback((id) => {
    setTabs((prev) => prev.filter((tab) => tab.id !== id))
  }, [])

  const getTab = useCallback((id) => tabs.find((tab) => tab.id === id), [tabs])
  const getPath = useCallback((id) => getTab(id).path, [getTab])
  const moveInHistory = useCallback(
    async (id, step) => {
      const tab = getTab(id)
      const historyIndex = tab.historyIndex + step
      if (historyIndex < 0 || historyIndex >= tab.history.length) return
      const ok = await loadTab(id, tab.history[historyIndex], (tab) => ({ ...tab, historyIndex }))
      if (ok) {
        setCursor(null)
        setSelectedFiles([])
      }
    },
    [getTab, loadTab]
  )
  const getFiles = useCallback((id) => getTab(id).files, [getTab])
  const getSelectedEntry = useCallback(
    (id, selectedFile) => {
      const dir = getPath(id)
      return getFiles(id).find((file) => concatPath(dir, file.name) === selectedFile)
    },
    [getPath, getFiles]
  )
  const getNeighbourID = useCallback(
    (id, idx) => {
      return tabs[tabs.indexOf(getTab(id)) + idx]?.id ?? null
    },
    [tabs, getTab]
  )
  const canMoveHistory = useCallback(
    (id) => {
      const tab = getTab(id)
      return {
        backwards: tab.historyIndex != 0,
        forwards: tab.history.length != tab.historyIndex + 1
      }
    },
    [getTab]
  )
  const reloadTab = useCallback(
    (id, startPath) =>
      loadTab(
        id,
        startPath,
        (tab, loaded) => {
          if (tab.path !== startPath) return null
          if (loaded === startPath) return tab
          if (tab.history[tab.historyIndex - 1] === loaded) {
            return {
              ...tab,
              history: tab.history.toSpliced(tab.historyIndex, 1),
              historyIndex: tab.historyIndex - 1
            }
          }
          return { ...tab, history: tab.history.with(tab.historyIndex, loaded) }
        },
        true
      ),
    [loadTab]
  )
  const refresh = useCallback(async () => {
    tabs.forEach((t) => reloadTab(t.id, t.path))
    setTreeVersion((prev) => prev + 1)
    const current = cursorRef.current
    if (!current) return

    const result = await window.api.exists(current)
    if (result.error) setCursor((c) => (c === current ? null : c))
  }, [tabs, reloadTab])
  const moveCursor = useCallback(
    (delta) => {
      const items = [...document.querySelectorAll(".file-list > .file")]
      const current = items.findIndex((el) => el.dataset.id === (cursor ?? selectedFiles.at(-1)))
      const next = items[Math.max(0, Math.min(current + delta, items.length - 1))]
      if (!next) return

      setCursor(next.dataset.id)
      next.scrollIntoView({ block: "nearest" })
    },
    [cursor, selectedFiles]
  )
  const expandSelection = useCallback(
    (delta) => {
      const items = [...document.querySelectorAll(".file-list > .file")]

      if (visualAnchor.current === null) {
        visualAnchor.current = cursor ?? selectedFiles.at(-1)
        visualDelta.current = 0
      }

      const anchorIdx = items.findIndex((el) => el.dataset.id === visualAnchor.current)
      if (anchorIdx === -1) return

      const cursorIdx = Math.max(
        0,
        Math.min(anchorIdx + visualDelta.current + delta, items.length - 1)
      )
      visualDelta.current = cursorIdx - anchorIdx

      const [start, end] = cursorIdx < anchorIdx ? [cursorIdx, anchorIdx] : [anchorIdx, cursorIdx]

      const newSelected = items.slice(start, end + 1).map((el) => el.dataset.id)
      setSelectedFiles(newSelected)
      setCursor(items.at(anchorIdx + visualDelta.current).dataset.id)
      items[cursorIdx].scrollIntoView({ block: "nearest" })
    },
    [cursor, selectedFiles]
  )
  const getTargets = useCallback(
    () => (selectedFiles.length ? selectedFiles : cursor ? [cursor] : []),
    [cursor, selectedFiles]
  )
  const setActiveTab = useCallback(
    (id) => {
      setActiveTabState(id)
      setSelectedFiles([])
      setCursor(null)
      resetVisual()
    },
    [resetVisual]
  )
  const openEntry = useCallback(
    async (path) => {
      const entry = getSelectedEntry(activeTab, path)
      if (!entry) return

      if (entry.isDirectory) navigate(activeTab, path)
      else await openFile(path)
    },
    [activeTab, getSelectedEntry, navigate]
  )
  const closeTab = useCallback(
    (tabId) => {
      if (tabs.length === 1) {
        showToast("Can't close Tab", "Can't close last open Tab", "error")
        return
      }
      const neighbourId = getNeighbourID(tabId, -1) ?? getNeighbourID(tabId, 1)
      setActiveTab(neighbourId)
      removeTab(tabId)
    },
    [getNeighbourID, removeTab, setActiveTab, tabs.length]
  )

  useEffect(() => {
    loadTab(initialTab.id, initialTab.path, (tab, loaded) => ({ ...tab, history: [loaded] }), true)
  }, [loadTab, initialTab])
  useEffect(() => {
    tabsRef.current = tabs
  }, [tabs])

  const watchKey = [...new Set(tabs.map((t) => t.path))].join("\0")
  useEffect(() => {
    window.api.setWatchedDirs(watchKey ? watchKey.split("\0") : [])
  }, [watchKey])

  useEffect(
    () =>
      window.api.onDirChanged((dir) => {
        tabsRef.current.filter((t) => t.path === dir).forEach((t) => reloadTab(t.id, dir))
      }),
    [reloadTab]
  )

  const value = useMemo(
    () => ({
      activeTab,
      setActiveTab,
      selectedFiles,
      setSelectedFiles,
      getTab,
      navigate,
      addTab,
      getPath,
      removeTab,
      getSelectedEntry,
      getFiles,
      moveInHistory,
      canMoveHistory,
      getNeighbourID,
      refresh,
      tabs,
      treeVersion,
      moveCursor,
      reloadTab,
      expandSelection,
      resetVisual,
      clipboard,
      getTargets,
      cursor,
      setCursor,
      openEntry,
      closeTab
    }),
    [
      activeTab,
      selectedFiles,
      navigate,
      addTab,
      getPath,
      removeTab,
      getSelectedEntry,
      getFiles,
      moveInHistory,
      canMoveHistory,
      getNeighbourID,
      refresh,
      tabs,
      setActiveTab,
      getTab,
      treeVersion,
      moveCursor,
      reloadTab,
      expandSelection,
      resetVisual,
      clipboard,
      getTargets,
      cursor,
      setCursor,
      openEntry,
      closeTab
    ]
  )

  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>
}

//eslint-disable-next-line
export const useTabs = () => useContext(TabsContext)
