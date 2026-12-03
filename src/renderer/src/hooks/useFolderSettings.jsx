import { useEffect, useMemo, useState, useRef, useCallback, createContext, useContext } from "react"

const FolderSettingsContext = createContext(null)

export function FolderSettingsProvider({ children, initial }) {
  const [folders, setFolders] = useState(initial ?? {})
  const lastSaved = useRef(folders)

  useEffect(() => {
    if (folders === lastSaved.current) return
    const save = () => {
      lastSaved.current = folders
      window.api.saveFolderSettings(folders)
    }
    const timer = setTimeout(save, 300)
    window.addEventListener("pagehide", save)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pagehide", save)
    }
  })

  const updateFolderSetting = useCallback((path, key, value) => {
    setFolders((prev) => ({ ...prev, [path]: { ...prev[path], [key]: value } }))
  }, [])

  const value = useMemo(() => ({ folders, updateFolderSetting }), [folders, updateFolderSetting])
  return <FolderSettingsContext.Provider value={value}>{children}</FolderSettingsContext.Provider>
}

//eslint-disable-next-line
export const useFolderSettings = () => useContext(FolderSettingsContext)
