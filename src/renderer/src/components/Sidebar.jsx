import { useEffect, useState } from "react"
import { useSettings } from "../hooks/useSettings"
import { useTabs } from "../hooks/useTabs"
import { concatPath, getCurrentDirName, readDirSafe } from "../utils/paths"
import {
  ChevronRightIcon,
  FolderIcon,
  HardDriveIcon,
  HouseIcon,
  FileTextIcon,
  ArrowDownToLineIcon,
  ImageIcon,
  StarIcon
} from "lucide-react"
import { startResize } from "../utils/resize"
import { visibleFiles } from "../utils/fileUtils"
import { showToast } from "../utils/toast"

const PLACE_ICONS = {
  house: HouseIcon,
  "file-text": FileTextIcon,
  download: ArrowDownToLineIcon,
  image: ImageIcon,
  star: StarIcon
}

export function Sidebar() {
  const { sidebarWidth, updateSetting } = useSettings()
  const [drives, setDrives] = useState([])

  useEffect(() => {
    window.api.listDrives().then((result) => {
      if (!Array.isArray(result)) {
        showToast("Failed to list drives", "Drives will not be shown", "error")
        return
      }
      if (!result.error) setDrives(result)
    })
  }, [])
  return (
    <div className="sidebar" style={{ width: sidebarWidth, flexShrink: 0 }}>
      <div className="sidebar-content">
        <Places />
        <Drives drives={drives} />
        <RootFolderList />
      </div>
      <div
        className="resize-handle sidebar-resize-handle"
        onMouseDown={(e) => {
          startResize(e, sidebarWidth, (width) => updateSetting("sidebarWidth", width))
        }}
      ></div>
    </div>
  )
}
function Drives({ drives }) {
  const { activeTab, navigate } = useTabs()

  return (
    <div className="drive-list">
      {drives.map((drive) => (
        <div key={drive.target} className="drive" onClick={() => navigate(activeTab, drive.target)}>
          <HardDriveIcon />
          <p>{drive.label ?? drive.target}</p>
        </div>
      ))}
    </div>
  )
}
function Places() {
  const [paths, setPaths] = useState({})
  const { places } = useSettings()

  useEffect(() => {
    places.forEach(({ folder }) => {
      window.api.getPath(folder).then((result) => {
        if (!folder) return
        if (!result.error) setPaths((prev) => ({ ...prev, [folder]: result.path }))
      })
    })
  }, [places])

  const { activeTab, navigate } = useTabs()

  return (
    <div className="places">
      <p>PLACES</p>
      {places.map(({ name, icon: icon, folder, fav, location }) => {
        const Icon = PLACE_ICONS[icon] ?? FolderIcon
        return (
          <div
            className="places-entry"
            key={folder ?? location}
            data-context={fav ? "place" : undefined}
            data-id={fav ? location : undefined}
            onClick={() => {
              if (!fav) paths[folder] && navigate(activeTab, paths[folder])
              else navigate(activeTab, location)
            }}
          >
            <Icon />
            <p>{name}</p>
          </div>
        )
      })}
    </div>
  )
}

export function RootFolderList() {
  return (
    <div className="folder-tree">
      <p>FOLDERS</p>
      <ul className="folder-list">
        <FLFolder path="/" />
      </ul>
    </div>
  )
}
export function FolderList({ files, curPath }) {
  const { showDotFiles } = useSettings()
  const flFolders = visibleFiles(files, showDotFiles)
    .filter((f) => f.isDirectory)
    .map((file) => <FLFolder key={file.name} path={concatPath(curPath, file.name)} />)

  return <ul className="folder-list">{flFolders}</ul>
}
export function FLFolder({ path }) {
  const [open, setOpen] = useState(false)
  const [children, setChildren] = useState([])
  const { activeTab, navigate, treeVersion } = useTabs()

  useEffect(() => {
    if (open) readDirSafe(path, setChildren)
  }, [open, path, treeVersion])

  return (
    <div className="fl-folder">
      <div className="fl-folder-content">
        <ChevronRightIcon
          className={`${open ? "arrow-open" : ""}`}
          style={{ cursor: "pointer" }}
          onClick={() => {
            setOpen((i) => !i)
          }}
        />
        <FolderIcon className="folder-icon" />
        <button onClick={() => navigate(activeTab, path)}>
          <p>{getCurrentDirName(path)}</p>
        </button>
      </div>
      {open && <FolderList files={children} curPath={path} />}
    </div>
  )
}
