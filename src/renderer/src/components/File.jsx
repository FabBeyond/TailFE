import { createElement, useState } from "react"
import { useSettings } from "../hooks/useSettings"
import { useTabs } from "../hooks/useTabs"
import { useUI } from "../hooks/useUI"
import { concatPath } from "../utils/paths"
import { FolderIcon } from "lucide-react"
import { timeAgo } from "../utils/timeAgo"
import { rename, openFile } from "../utils/fileActions.js"
import { bytesToReadable, getFileExtension } from "../utils/fileUtils.js"
import { getFileIcon } from "../utils/fileIcons.js"
import { confirm } from "../utils/confirmation.js"

const EXECUTABLE_EXTENSIONS = [
  "exe",
  "com",
  "bat",
  "cmd",
  "ps1",
  "vbs",
  "js",
  "jse",
  "wsf",
  "wsh",
  "hta",
  "scr",
  "pif",
  "msi",
  "lnk",
  "url",
  "cpl",
  "reg",
  "jar",
  "app",
  "command",
  "tool",
  "terminal",
  "pkg",
  "mpkg",
  "webloc",
  "inetloc",
  "fileloc",
  "desktop",
  "AppImage",
  "sh",
  "run"
]

function RenameInput({ initialName, onSubmit, onCancel }) {
  const [name, setName] = useState(initialName)

  return (
    <input
      type="text"
      autoFocus
      className="rename-input"
      value={name}
      onChange={(e) => setName(e.target.value)}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={onCancel}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSubmit(name)
        else if (e.key === "Escape") onCancel()
      }}
    />
  )
}

function File({ file, tabId, tabPath }) {
  const { mainZoom, columnWidths, darkenDotFiles, showExecutionConfirmation } = useSettings()
  const { selectedFiles, setSelectedFiles, refresh, navigate } = useTabs()
  const { renaming, setRenaming, insertMode, kbdSearchLet } = useUI()

  const path = concatPath(tabPath, file.name)

  return (
    <div
      className={`file ${selectedFiles.includes(path) ? "selected" : ""} ${file.name.startsWith(".") && darkenDotFiles ? "dotfile" : ""}`}
      data-context="file"
      data-id={path}
      data-is-directory={file.isDirectory}
      onClick={() => {
        setSelectedFiles([path])
      }}
      onDoubleClick={async () => {
        if (file.isDirectory) {
          navigate(tabId, path)
        } else {
          if (showExecutionConfirmation && EXECUTABLE_EXTENSIONS.includes(getFileExtension(path))) {
            const result = await confirm("This is an executable file!", "Run", "Cancel")
            if (!result) return
          }

          await openFile(path)
        }
      }}
    >
      <button style={{ fontSize: mainZoom }}>
        <div className="file-name" style={{ width: columnWidths.nameCol }}>
          {file.isDirectory ? <FolderIcon /> : createElement(getFileIcon(file.name))}
          {renaming && selectedFiles.length === 1 && selectedFiles[0] === path ? (
            <RenameInput
              initialName={file.name}
              onSubmit={async (name) => {
                const newPath = concatPath(tabPath, name)
                const ok = name && name !== file.name && (await rename(path, newPath, refresh))
                setRenaming(false)
                if (ok) setSelectedFiles([newPath])
              }}
              onCancel={() => setRenaming(false)}
            />
          ) : (
            <HighlightedName name={file.name} typed={insertMode ? kbdSearchLet : ""} />
          )}
        </div>
        <div className="file-size" style={{ width: columnWidths.sizeCol }}>
          {!file.isDirectory && file.size != null && <p>{bytesToReadable(file.size)}</p>}
        </div>
        <div className="file-last-modified">
          {file.lastModified && <p>{timeAgo.format(file.lastModified)}</p>}
        </div>
      </button>
    </div>
  )
}
function HighlightedName({ name, typed }) {
  if (!typed || !name.startsWith(typed)) {
    return <p>{name}</p>
  }
  return (
    <p>
      <span className="insert-typed">{name.slice(0, typed.length)}</span>
      {name.slice(typed.length)}
    </p>
  )
}

export default File
