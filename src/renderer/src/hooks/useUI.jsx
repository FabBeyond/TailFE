import { createContext, useContext, useMemo, useState } from "react"

const UIContext = createContext(null)

export function UIProvider({ children }) {
  const [menu, setMenu] = useState(null)
  const [renaming, setRenaming] = useState(false)
  const [pathWriting, setPathWriting] = useState(false)
  const [curMode, setCurMode] = useState("normal")
  const [kbdSearchLet, setKdbSearchLet] = useState("")
  const [overlay, setOverlay] = useState(null)

  const value = useMemo(
    () => ({
      menu,
      setMenu,
      renaming,
      setRenaming,
      pathWriting,
      setPathWriting,
      curMode,
      setCurMode,
      kbdSearchLet,
      setKdbSearchLet,
      overlay,
      setOverlay
    }),
    [menu, renaming, pathWriting, curMode, kbdSearchLet, overlay]
  )

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

//eslint-disable-next-line
export const useUI = () => useContext(UIContext)
