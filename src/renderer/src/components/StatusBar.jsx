import { useTabs } from "../hooks/useTabs"
import { isExcluded, visibleFiles } from "../utils/fileUtils"
import { useSettings } from "../hooks/useSettings"
import { useUI } from "../hooks/useUI"

function StatusBar() {
  const { getFiles, activeTab, selectedFiles } = useTabs()
  const { showDotFiles, typeExclusions } = useSettings()
  const { curMode, kbdSearchLet } = useUI()

  const files = { files: [], dirs: [] }
  getFiles(activeTab).map((file) =>
    file.isDirectory
      ? files.dirs.push(file)
      : !isExcluded(file, typeExclusions) && files.files.push(file)
  )

  const visibleFilesLength = visibleFiles(files.files, showDotFiles).length
  const visibleDirsLength = visibleFiles(files.dirs, showDotFiles).length

  return (
    <div className="statusbar">
      <p className="file-count">
        {visibleFilesLength} File{visibleFilesLength === 1 ? "" : "s"}
      </p>
      <p className="file-count">
        {visibleDirsLength} Director{visibleDirsLength === 1 ? "y" : "ies"}
      </p>
      {selectedFiles.length != 0 && (
        <>
          <p className="seperator">|</p>
          <p className="file-count">{selectedFiles.length} selected</p>
        </>
      )}
      <div style={{ flex: 1 }} />
      <div className="insert-typed">
        <p>{kbdSearchLet}</p>
      </div>
      <div className="mode-indicator">
        <p>{curMode.toUpperCase()}</p>
      </div>
    </div>
  )
}

export default StatusBar
