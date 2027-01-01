import { useEffect, useRef } from "react"
import { useSettings } from "./hooks/useSettings"
import { useTabs } from "./hooks/useTabs"
import { useUI } from "./hooks/useUI"
import { getCurrentDirName, getLastPathElement } from "./utils/paths"
import TopBar from "./components/TopBar"
import Tab from "./components/Tab"
import Properties from "./components/Modals/Properties.jsx"
import Toast from "./components/Modals/Toast.jsx"
import { Sidebar } from "./components/Sidebar"
import ContextMenu from "./components/Modals/ContextMenu"
import {
  onFileDragLeave,
  onFileDragOver,
  onFileDragStart,
  onFileDrop,
  startDrag
} from "./utils/drag.js"
import { handleKeybinds } from "./utils/keybinds.js"
import Confirmation from "./components/Modals/Confirmation.jsx"
import Settings from "./components/Modals/Settings.jsx"
import StatusBar from "./components/StatusBar.jsx"
import SetupScreen from "./components/Modals/SetupScreen.jsx"
import { useSearch } from "./hooks/useSearch.jsx"
import SearchResults from "./components/Modals/SearchResults.jsx"
import KeybindingsOverview from "./components/Modals/KeybindingsOverview.jsx"
import OpenWith from "./components/Modals/OpenWith.jsx"
import SearchFilters from "./components/Modals/AdvancedSearch.jsx"
import ConflictDialog from "./components/Modals/ConflictDialog.jsx"

function App() {
  const settings = useSettings()
  const usedTabs = useTabs()
  const ui = useUI()
  const search = useSearch()
  const { activeTab, setActiveTab, setSelectedFiles, tabs, getPath } = usedTabs
  const { setMenu } = ui

  // merged view of all contexts for window listeners and drag handlers
  const statesRef = useRef({ ...settings, ...usedTabs, ...ui, ...search })
  const dragBoxRef = useRef(null)

  useEffect(() => {
    statesRef.current = { ...settings, ...usedTabs, ...ui, ...search }
  })

  useEffect(() => {
    const listener = (e) => handleKeybinds(e, statesRef.current)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])

  useEffect(() => {
    const guard = (e) => {
      if (e.defaultPrevented) return

      e.preventDefault()
      e.dataTransfer.dropEffect = "none"
    }
    const block = (e) => e.preventDefault()

    window.addEventListener("dragover", guard)
    window.addEventListener("drop", block)
    return () => {
      window.removeEventListener("dragover", guard)
      window.removeEventListener("drop", block)
    }
  }, [])

  useEffect(() => {
    const listener = (e) => {
      e.preventDefault()
      const target = e.target.closest("[data-context]")
      setMenu({
        x: e.clientX,
        y: e.clientY,
        type: target?.dataset.context ?? "background",
        target: target?.dataset.id ?? null,
        isDirectory: target?.dataset.isDirectory === "true"
      })
    }
    window.addEventListener("contextmenu", listener)
    return () => window.removeEventListener("contextmenu", listener)
  }, [setMenu])

  useEffect(() => {
    window.api.setWindowTitle(`TailFE - ${getLastPathElement(getPath(activeTab))}`)
  })

  const scale = settings.radiusPercent / 100

  const radiusSM = 10 * scale
  const radiusMD = 20 * scale
  const radiusLG = 30 * scale

  if (!settings.completedSetup)
    return (
      <div
        className="app"
        style={{
          "--radius-sm": radiusSM + "px",
          "--radius-md": radiusMD + "px",
          "--radius-lg": radiusLG + "px",
          fontFamily: '"IBM Plex Sans Variable", system-ui, sans-serif'
        }}
      >
        <SetupScreen />
      </div>
    )

  const customFontEnabled = settings.customFont !== ""
  const fontCss = customFontEnabled
    ? `${settings.customFont}, "IBM Plex Sans Variable", system-ui, sans-serif`
    : 'IBM Plex Sans Variable", system-ui, sans-serif'

  return (
    <div
      className="app"
      style={{
        "--radius-sm": radiusSM + "px",
        "--radius-md": radiusMD + "px",
        "--radius-lg": radiusLG + "px",
        fontFamily: fontCss
      }}
    >
      <TopBar />
      <div className="bottom-part">
        <Sidebar />
        <div className="tabs">
          <div className="tab-headers">
            {tabs.map((item) => (
              <div
                key={item.id}
                className="tab-header"
                onClick={() => {
                  setActiveTab(item.id)
                }}
                style={{
                  backgroundColor:
                    activeTab == item.id ? "var(--accent-faded)" : "var(--bars-colors)"
                }}
                data-id={item.id}
                data-context="tab"
              >
                <p>{getCurrentDirName(item.path)}</p>
              </div>
            ))}
          </div>
          <div
            className="tab-list"
            onMouseDown={(e) => {
              if (!e.target.closest(".file")) startDrag(e, dragBoxRef.current, setSelectedFiles)
            }}
            onDragStart={(e) => onFileDragStart(e, statesRef)}
            onDragOver={(e) => onFileDragOver(e, statesRef)}
            onDragLeave={(e) => onFileDragLeave(e)}
            onDrop={(e) => onFileDrop(e, statesRef)}
          >
            <Tab key={activeTab} />
          </div>
        </div>
      </div>
      <StatusBar />
      <ContextMenu />
      <Toast />
      <Properties />
      <div
        className="drag-box"
        ref={dragBoxRef}
        style={{ position: "fixed", display: "none" }}
      ></div>
      <Confirmation />
      <Settings />
      <SearchResults />
      <KeybindingsOverview />
      <OpenWith />
      <SearchFilters />
      <ConflictDialog />
    </div>
  )
}

export default App
