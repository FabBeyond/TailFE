import { useTabs } from "../hooks/useTabs"
import { visibleFiles } from "../utils/fileUtils"
import { useSettings } from "../hooks/useSettings"
import { useUI } from "../hooks/useUI"

function StatusBar() {
  const { getFiles, activeTab, selectedFiles } = useTabs()
  const { showDotFiles } = useSettings()
  const { curMode } = useUI()

  const files = { files: [], dirs: [] }
  getFiles(activeTab).map((file) =>
    file.isDirectory ? files.dirs.push(file) : files.files.push(file)
  )

  return (
    <div className="statusbar">
      <p className="file-count">{visibleFiles(files.files, showDotFiles).length} Files</p>
      <p className="file-count">{visibleFiles(files.dirs, showDotFiles).length} Directories</p>
      {selectedFiles.length != 0 && (
        <>
          <p className="seperator">|</p>
          <p className="file-count">{selectedFiles.length} selected</p>
        </>
      )}
      <div style={{ flex: 1 }} />
      <div className="mode-indicator">
        <p>{curMode === "insert" ? "INSERT" : "NORMAL"}</p>
      </div>
    </div>
  )
}

export default StatusBar
