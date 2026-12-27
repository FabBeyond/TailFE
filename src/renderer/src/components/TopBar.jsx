import { Fragment, useState } from "react"
import { useTabs } from "../hooks/useTabs"
import { useSearch } from "../hooks/useSearch"
import { useUI } from "../hooks/useUI"
import { removeLastPathElement, pathParts } from "../utils/paths"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowUp,
  SettingsIcon,
  SlidersVerticalIcon
} from "lucide-react"
import { useSettings } from "../hooks/useSettings"
import { startResizeDelta } from "../utils/resize"

function AddressInput({ initialPath, activeTab, setPathWriting, navigate }) {
  const [tempPath, setTempPath] = useState(initialPath)

  return (
    <input
      className="address-bar"
      type="text"
      value={tempPath}
      autoFocus
      onChange={(e) => {
        setTempPath(e.target.value)
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter") {
          const input = e.target
          navigate(activeTab, tempPath).then(() => input.blur())
        } else if (e.key === "Escape") {
          e.target.blur()
        }
      }}
      onBlur={() => {
        setPathWriting(false)
      }}
    />
  )
}
function AddressBarPart({ label, fullPath }) {
  const { navigate, activeTab } = useTabs()
  return (
    <button
      className="address-bar-part"
      onClick={(e) => {
        e.stopPropagation()
        navigate(activeTab, fullPath)
      }}
    >
      {label}
    </button>
  )
}
function SlashSeparator() {
  return (
    <div className="slash-separator">
      <p>/</p>
    </div>
  )
}
function Search() {
  const [input, setInput] = useState("")
  const { search } = useSearch()
  const { getPath, activeTab } = useTabs()
  const { searchWidth } = useSettings()
  const { setOverlay } = useUI()

  return (
    <div className="search-bar" style={{ width: `${searchWidth}px` }}>
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        className="search-input"
        placeholder="Search..."
        onKeyUp={(e) => {
          if (e.key === "Enter") {
            if (input !== "") search(getPath(activeTab), input, null)
            e.target.blur()
          } else if (e.key === "Escape") {
            e.target.blur()
          }
        }}
      />
      <SlidersVerticalIcon
        className="search-options"
        onClick={() => setOverlay({ type: "searchfilters" })}
      />
    </div>
  )
}

function TopBar() {
  const { activeTab, moveInHistory, getPath, canMoveHistory, navigate } = useTabs()
  const { pathWriting, setPathWriting, setOverlay } = useUI()
  const splitPaths = pathParts(getPath(activeTab))
  const historyMove = canMoveHistory(activeTab)
  const { searchWidth, updateSetting, longPathStyle } = useSettings()

  return (
    <div className="top-bar">
      <ChevronLeftIcon
        className={historyMove.backwards ? "" : "disabled"}
        onClick={() => moveInHistory(activeTab, -1)}
      />
      <ChevronRightIcon
        className={historyMove.forwards ? "" : "disabled"}
        onClick={() => moveInHistory(activeTab, 1)}
      />
      <ArrowUp
        className={splitPaths.length != 0 ? "" : "disabled"}
        onClick={() => {
          navigate(activeTab, removeLastPathElement(getPath(activeTab)))
        }}
      />
      {!pathWriting ? (
        <div
          className="address-bar"
          onClick={() => {
            setPathWriting(true)
          }}
          style={longPathStyle === "scroll" ? { overflowX: "auto" } : {}}
        >
          {splitPaths.length == 0 && <SlashSeparator />}
          {splitPaths.map((item) => (
            <Fragment key={item.path}>
              <SlashSeparator />
              <AddressBarPart label={item.label} fullPath={item.path} />
            </Fragment>
          ))}
        </div>
      ) : (
        <AddressInput
          key={`${activeTab}-${getPath(activeTab)}`}
          initialPath={getPath(activeTab)}
          activeTab={activeTab}
          navigate={navigate}
          setPathWriting={setPathWriting}
        />
      )}
      <div
        className="resize-handle"
        style={{ height: "40px" }}
        onMouseDown={(e) => {
          startResizeDelta(e, searchWidth, (width) => {
            updateSetting("searchWidth", width)
          })
        }}
      />
      <Search />
      <SettingsIcon onClick={() => setOverlay({ type: "settings" })} />
    </div>
  )
}

export default TopBar
