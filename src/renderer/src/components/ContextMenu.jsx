import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useTabs } from "../hooks/useTabs"
import { useUI } from "../hooks/useUI"
import { createFolder, deleteFile, openFile } from "../utils/fileActions"
import { getFileExtension } from "../utils/fileUtils.js"
import { getLastPathElement } from "../utils/paths"
import {
  FolderIcon,
  SquareArrowOutUpRightIcon,
  FolderPlusIcon,
  InfoIcon,
  TrashIcon,
  FolderArchiveIcon,
  EyeIcon,
  CalendarIcon,
  ChevronRightIcon,
  StarIcon,
  XIcon
} from "lucide-react"
import { errorMessage, showToast } from "../utils/toast.js"
import { concatPath, getCurrentDirName, IS_WIN } from "../utils/paths"
import { useSettings } from "../hooks/useSettings.jsx"
import { useFolderSettings } from "../hooks/useFolderSettings.jsx"
import { confirm } from "../utils/confirmation.js"

function ContextMenu() {
  const { menu, setMenu, setRenaming, setOverlay } = useUI()
  const {
    activeTab,
    setSelectedFiles,
    setActiveTab,
    selectedFiles,
    navigate,
    addTab,
    getPath,
    removeTab,
    getNeighbourID,
    refresh,
    tabs,
    getSelectedEntry
  } = useTabs()
  const {
    showDeleteConfirmation,
    showExecutionConfirmation,
    categorizeDays,
    updateSetting,
    places,
    showZipBombWarning
  } = useSettings()
  const menuRef = useRef(null)
  const [submenu, setSubmenu] = useState(null)
  const { updateFolderSetting, folders } = useFolderSettings()
  const dir = getPath(activeTab)
  const isCategorized = folders[dir]?.categorizeDays ?? categorizeDays
  const [pos, setPos] = useState(null)

  useEffect(() => {
    if (!menu) return
    if (menu.type === "file") {
      setSelectedFiles((prev) => (prev.includes(menu.target) ? prev : [menu.target]))
    } else if (menu.type === "tab") setActiveTab(menu.target)
    function onClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenu(null)
      }
    }
    window.addEventListener("click", onClick)
    return () => window.removeEventListener("click", onClick)
  }, [menu, setMenu, setSelectedFiles, setActiveTab])

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return

    const { width, height } = menuRef.current.getBoundingClientRect()
    const margin = 8

    let x = menu.x
    let y = menu.y

    if (x + width > window.innerWidth - margin) x = menu.x - width
    if (y + height > window.innerHeight - margin) y = menu.y - height
    x = Math.max(margin, Math.min(x, window.innerWidth - width - margin))
    y = Math.max(margin, Math.min(y, window.innerHeight - height - margin))
    setPos({ x, y })
  }, [menu])

  if (!menu) return null

  const isEntry = !!menu.target && menu.type === "file"
  const isDirectory = isEntry && menu.isDirectory
  const isTab = !!menu.target && menu.type === "tab"
  const isDriveRoot = IS_WIN && /^[A-Z]:\/$/.test(menu.target)
  const atThisPC = IS_WIN && getPath(activeTab) === "/"
  const isArchive = getFileExtension(menu.target) === "zip"
  const isFavPlace = !!menu.target && menu.type == "place"
  const isFav = places.some((place) => place.location === menu.target)

  const groups = [
    [
      {
        name: "Open",
        icon: FolderIcon,
        show: isEntry,
        action: async () => {
          if (menu.isDirectory) {
            navigate(activeTab, menu.target)
          } else {
            await openFile(
              menu.target,
              showExecutionConfirmation && getSelectedEntry(activeTab, menu.target).needsExecWarning
            )
          }
        }
      },
      {
        name: "Open With",
        icon: SquareArrowOutUpRightIcon,
        show: isEntry,
        action: () => console.log("open chooser")
      },
      {
        name: "Open in new Tab",
        icon: SquareArrowOutUpRightIcon,
        show: isDirectory,
        action: () => addTab(menu.target)
      },
      {
        name: isFav ? "Remove from favourites" : "Add to favourites",
        icon: StarIcon,
        show: isDirectory || isFavPlace,
        action: () => {
          const existingFav = places.find((place) => place.location === menu.target)
          if (!existingFav) {
            updateSetting(
              "places",
              places.concat({
                name: getLastPathElement(menu.target),
                icon: "star",
                fav: true,
                location: menu.target
              })
            )
          } else {
            updateSetting(
              "places",
              places.filter((place) => place.location !== menu.target)
            )
          }
        }
      },
      {
        name: "Extract",
        icon: FolderArchiveIcon,
        show: isEntry && isArchive,
        action: async () => {
          let result = await window.api.extractArchive(menu.target)
          if (result.confirm) {
            if (showZipBombWarning) {
              const ok = await confirm(result.confirm, {
                title: "Large archive",
                confirmText: "Extract anyway"
              })
              if (!ok) return
            }
            result = await window.api.extractArchive(menu.target, { force: true })
          }

          if (result.error)
            showToast("Couldn't extract archive", errorMessage(result.error), "error")
          refresh()
        }
      },
      {
        name: "Archive",
        icon: FolderArchiveIcon,
        show: isEntry,
        action: async () => {
          const name = getCurrentDirName(selectedFiles[0])
          const dest = concatPath(getPath(activeTab), `${name}.zip`)
          const result = await window.api.createArchive(selectedFiles, dest)
          if (result.error)
            showToast("Couldn't create archive", errorMessage(result.error), "error")
          refresh()
        }
      }
    ],
    [
      {
        name: "New Folder",
        icon: FolderPlusIcon,
        show: !atThisPC,
        action: async () => {
          const path = await createFolder(getPath(activeTab), refresh)
          if (path) {
            setSelectedFiles([path])
            setRenaming(true)
          }
        }
      },
      {
        name: "View",
        icon: EyeIcon,
        show: true,
        category: true,
        submenuId: "view"
      },
      {
        name: "Properties",
        icon: InfoIcon,
        show: isEntry,
        action: () => setOverlay({ type: "properties", path: menu.target })
      }
    ],
    [
      {
        name: "Close Tab",
        icon: XIcon,
        show: isTab,
        action: () => {
          if (tabs.length === 1) {
            showToast("Can't close Tab", "Can't close last open Tab", "error")
            return
          }
          const neighbourId = getNeighbourID(menu.target, -1) ?? getNeighbourID(menu.target, 1)
          setActiveTab(neighbourId)
          removeTab(menu.target)
        }
      },
      {
        name: "Delete",
        icon: TrashIcon,
        show: isEntry && !isDriveRoot,
        action: () => deleteFile(selectedFiles, refresh, showDeleteConfirmation)
      }
    ]
  ]
    .map((group) => group.filter((item) => item.show))
    .filter((group) => group.length > 0)

  const submenus = {
    view: [
      [
        {
          name: "Categorize by date modified",
          icon: CalendarIcon,
          action: async () => {
            updateFolderSetting(dir, "categorizeDays", !isCategorized)
          }
        }
      ]
    ]
  }

  return (
    <div
      className="context-menu"
      style={{ left: pos?.x ?? menu.x, top: pos?.y ?? menu.y }}
      onMouseLeave={() => {
        setSubmenu(null)
      }}
      ref={menuRef}
    >
      <div className="main-menu">
        {groups.map((group, idx) => (
          <Fragment key={idx}>
            {idx > 0 && <div className="context-menu-divider"></div>}
            <ul>
              {group.map(({ name, icon: Icon, action, category, submenuId }) => (
                <li key={name}>
                  <button
                    onClick={async () => {
                      if (category) return

                      await action()
                      setMenu(null)
                      return
                    }}
                    onMouseEnter={(e) => {
                      if (!category) {
                        setSubmenu(null)
                        return
                      }

                      setSubmenu({
                        submenuId: submenuId,
                        position:
                          e.currentTarget.getBoundingClientRect().top -
                          menuRef.current.getBoundingClientRect().top
                      })
                    }}
                  >
                    <Icon />
                    <div className="context-menu-text">
                      {!category ? (
                        name
                      ) : (
                        <>
                          <p>{name}</p> <ChevronRightIcon />
                        </>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Fragment>
        ))}
      </div>
      {submenu && (
        <SubMenu
          position={submenu.position}
          groups={submenus[submenu.submenuId]}
          setMenu={() => {
            setSubmenu(null)
            setMenu(null)
          }}
        />
      )}
    </div>
  )
}

function SubMenu({ position, groups, setMenu }) {
  const ref = useRef(null)
  const [flipLeft, setFlipLeft] = useState(false)
  const [offset, setOffset] = useState(position)

  useLayoutEffect(() => {
    const el = ref.current
    const parent = el.parentElement.getBoundingClientRect()
    const { width, height } = el.getBoundingClientRect()
    const margin = 8

    setFlipLeft(parent.right + width > window.innerWidth - margin)
    const maxOffset = window.innerHeight - margin - height - parent.top
    setOffset(Math.max(margin - parent.top, Math.min(position, maxOffset)))
  }, [position])

  return (
    <div
      ref={ref}
      className={`context-menu-submenu ${flipLeft ? "flip-left" : ""}`}
      style={{ transform: `translateY(${offset}px)` }}
    >
      {groups.map((group, idx) => (
        <Fragment key={idx}>
          {idx > 0 && <div className="context-menu-divider"></div>}
          <ul>
            {group.map(({ name, icon: Icon, action, category }) => (
              <li key={name}>
                <button
                  onClick={async () => {
                    if (category) return

                    await action()
                    setMenu(null)
                    return
                  }}
                >
                  <Icon />
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  )
}

export default ContextMenu
