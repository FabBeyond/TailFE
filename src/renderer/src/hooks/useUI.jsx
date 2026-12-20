import { createContext, useContext, useMemo, useState } from "react"

const UIContext = createContext(null)

export function UIProvider({ children }) {
  const [menu, setMenu] = useState(null)
  const [renaming, setRenaming] = useState(false)
  const [propertiesShown, setPropertiesShown] = useState(false)
  const [pathWriting, setPathWriting] = useState(false)
  const [curMode, setCurMode] = useState("normal")
  const [kbdSearchLet, setKdbSearchLet] = useState("")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [searchResultsOpen, setSearchResultsOpen] = useState(false)
  const [keybindingsShown, setKeybindingsShown] = useState(false)

  const value = useMemo(
    () => ({
      menu,
      setMenu,
      renaming,
      setRenaming,
      propertiesShown,
      setPropertiesShown,
      pathWriting,
      setPathWriting,
      curMode,
      setCurMode,
      kbdSearchLet,
      setKdbSearchLet,
      settingsOpen,
      setSettingsOpen,
      searchResultsOpen,
      setSearchResultsOpen,
      keybindingsShown,
      setKeybindingsShown
    }),
    [
      menu,
      renaming,
      propertiesShown,
      pathWriting,
      curMode,
      kbdSearchLet,
      settingsOpen,
      searchResultsOpen,
      keybindingsShown
    ]
  )

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

//eslint-disable-next-line
export const useUI = () => useContext(UIContext)
