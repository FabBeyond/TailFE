import { Fragment, useEffect, useState } from "react"
import { useSettings } from "../hooks/useSettings"
import { useTabs } from "../hooks/useTabs"
import { useUI } from "../hooks/useUI"
import { startColumnResize } from "../utils/resize"
import { isExcluded, sortFiles, visibleFiles } from "../utils/fileUtils.js"
import File from "./File"
import { ChevronUp } from "lucide-react"
import { useFolderSettings } from "../hooks/useFolderSettings.jsx"
import { concatPath } from "../utils/paths.js"

const COLUMNS = [
  { key: "name", label: "Name", className: "name", widthKey: "nameCol" },
  { key: "size", label: "Size", className: "size", widthKey: "sizeCol" },
  { key: "type", label: "Type", className: "type", widthKey: "typeCol" },
  { key: "modified", label: "Last Modified", className: "last-modified" }
]

const midnight = (d = new Date()) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
const DOWNLOADS_CATEGORIES = (t) => {
  const now = new Date()

  const today = midnight(now)

  const yesterday = midnight(now)
  yesterday.setDate(today.getDate() - 1)

  const thisWeek = midnight(now)
  thisWeek.setDate(today.getDate() - ((today.getDay() + 6) % 7))

  const lastWeek = midnight(thisWeek)
  lastWeek.setDate(thisWeek.getDate() - 7)

  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const thisYear = new Date(now.getFullYear(), 0, 1)

  if (t >= today) return "today"
  if (t >= yesterday) return "yesterday"
  if (t >= thisWeek) return "this_week"
  if (t >= lastWeek) return "last_week"
  if (t >= thisMonth) return "this_month"
  if (t >= lastMonth) return "last_month"
  if (t >= thisYear) return "this_year"
  return "long_time_ago"
}

function Tab() {
  const { mainZoom, sortingMode, foldersOnTop, showDotFiles, categorizeDays, typeExclusions } =
    useSettings()
  const { folders } = useFolderSettings()
  const {
    getFiles,
    activeTab,
    getPath,
    setSelectedFiles,
    selectedFiles,
    navigate,
    refresh,
    cursor,
    setCursor
  } = useTabs()
  const { renaming, setRenaming, curMode, kbdSearchLet } = useUI()
  const dir = getPath(activeTab)
  const folder = folders[dir] ?? {}
  const effectiveSorting = folder.sortingMode ?? sortingMode
  const categorizeDaysSetting = folder.categorizeDays ?? categorizeDays

  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000)
    return () => clearInterval(id)
  }, [])

  const files = visibleFiles(getFiles(activeTab), showDotFiles).filter(
    (file) => !isExcluded(file, typeExclusions)
  )

  let fileCategories = {
    today: { label: "Today", files: [] },
    yesterday: { label: "Yesterday", files: [] },
    this_week: { label: "This week", files: [] },
    last_week: { label: "Last week", files: [] },
    this_month: { label: "This month", files: [] },
    last_month: { label: "Last month", files: [] },
    this_year: { label: "This year", files: [] },
    long_time_ago: { label: "A long time ago", files: [] }
  }
  files.map((file) => fileCategories[DOWNLOADS_CATEGORIES(file.lastModified)].files.push(file))
  const sortedFiles = Object.fromEntries(
    Object.entries(fileCategories).map(([k, v]) => [
      k,
      { label: v.label, files: sortFiles(v.files, effectiveSorting, foldersOnTop) }
    ])
  )

  const renderFile = (file) => {
    const filePath = concatPath(dir, file.name)
    return (
      <File
        key={file.name}
        file={file}
        tabId={activeTab}
        tabPath={dir}
        onSelect={setSelectedFiles}
        isSelected={selectedFiles.includes(filePath)}
        isCursor={cursor === filePath}
        setCursor={setCursor}
        isRenaming={renaming && selectedFiles.length === 1 && selectedFiles[0] === filePath}
        setRenaming={setRenaming}
        typed={curMode === "insert" && file.name.startsWith(kbdSearchLet) ? kbdSearchLet : ""}
        refresh={refresh}
        navigate={navigate}
      />
    )
  }

  let filesCategorized
  if (categorizeDaysSetting) {
    filesCategorized = Object.entries(sortedFiles).map(([k, v]) => {
      if (v.files.length == 0) return

      return (
        <Fragment key={k}>
          <FileCategory className="file-category" name={v.label} />
          {v.files.map(renderFile)}
        </Fragment>
      )
    })
  } else {
    filesCategorized = sortFiles(files, effectiveSorting, foldersOnTop).map(renderFile)
  }

  return (
    <>
      <div
        className="files-headers"
        style={{ fontSize: mainZoom }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {COLUMNS.map((column) => (
          <FileHeader key={column.key} column={column} />
        ))}
      </div>
      <ul className="file-list">{filesCategorized}</ul>
    </>
  )
}

function FileCategory({ name }) {
  return <p className="file-category">{name}</p>
}

function FileHeader({ column }) {
  const { columnWidths, updateSetting, sortingMode } = useSettings()
  const { key, label, className, widthKey } = column
  const active = sortingMode.key === key

  return (
    <>
      <div className="file-header">
        <p
          className={className}
          style={widthKey && { width: columnWidths[widthKey] - 4 }}
          onClick={() => updateSetting("sortingMode", { key, desc: active && !sortingMode.desc })}
        >
          {label}
        </p>
        {active && <ChevronUp style={{ rotate: sortingMode.desc ? "0deg" : "180deg" }} />}
      </div>
      {widthKey && (
        <div
          className="resize-handle"
          onMouseDown={(e) =>
            startColumnResize(
              e,
              columnWidths,
              (updater) => updateSetting("columnWidths", updater),
              widthKey
            )
          }
        ></div>
      )}
    </>
  )
}

export default Tab
