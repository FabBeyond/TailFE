import { createElement, useState } from "react"
import { useSettings } from "../hooks/useSettings"
import { useTabs } from "../hooks/useTabs"
import { useUI } from "../hooks/useUI"
import { concatPath, IS_WIN } from "../utils/paths"
import { FolderIcon, LinkIcon } from "lucide-react"
import { timeAgo } from "../utils/timeAgo"
import { rename, openFile } from "../utils/fileActions.js"
import { bytesToReadable } from "../utils/fileUtils.js"
import { getFileIcon } from "../utils/fileIcons.js"
import { confirm } from "../utils/confirmation.js"
import { showToast } from "../utils/toast.js"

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
  const isRenaming = renaming && selectedFiles.length === 1 && selectedFiles[0] === path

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
          if (showExecutionConfirmation && file.needsExecWarning) {
            const result = await confirm("This is an executable file!", "Run", "Cancel")
            if (!result) return
          }

          await openFile(path)
        }
      }}
      draggable={!isRenaming}
    >
      <button style={{ fontSize: mainZoom }}>
        <div className="file-name" style={{ width: columnWidths.nameCol }}>
          <div className="file-icon">
            {file.isDirectory ? <FolderIcon /> : createElement(getFileIcon(file.name))}
            {file.symlink && <LinkIcon className="file-badge" />}
          </div>
          {isRenaming ? (
            <RenameInput
              initialName={file.name}
              onSubmit={async (name) => {
                const newPath = concatPath(tabPath, name)
                const trimmedName = name.trim()
                if (
                  trimmedName === "." ||
                  trimmedName === ".." ||
                  trimmedName.includes("/") ||
                  (IS_WIN && trimmedName.includes("\\"))
                ) {
                  showToast(
                    "Couldn't rename file!",
                    "File name includes illegal characters",
                    "error"
                  )
                  return
                }
                const ok = name && name !== file.name && (await rename(path, newPath, refresh))
                setRenaming(false)
                if (ok) setSelectedFiles([newPath])
              }}
              onCancel={() => setRenaming(false)}
            />
          ) : (
            <FileName
              name={file.name}
              isDirectory={file.isDirectory}
              typed={insertMode ? kbdSearchLet : ""}
            />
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

function splitName(name, isDirectory) {
  const dot = name.lastIndexOf(".")
  if (isDirectory || dot <= 0) return [name, ""]
  const cut = Math.max(0, dot - 4)
  return [name.slice(0, cut), name.slice(cut)]
}
function FileName({ name, isDirectory, typed }) {
  const [head, tail] = splitName(name, isDirectory)
  const matched = typed && name.startsWith(typed) ? typed.length : 0

  const highlight = (text, offset) => {
    const n = Math.min(Math.max(matched - offset, 0), text.length)
    return (
      <>
        {n > 0 && <span className="insert-typed">{text.slice(0, n)}</span>}
        {text.slice(n)}
      </>
    )
  }

  return (
    <p className="name" title={name}>
      <span className="name-head">{highlight(head, 0)}</span>
      <span className="name-tail">{highlight(tail, head.length)}</span>
    </p>
  )
}

export default File
