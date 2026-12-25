import { createContext, useContext, useEffect, useLayoutEffect, useState } from "react"
import { applyCustomCss } from "../utils/customCss.js"
import { useSettings } from "./useSettings.jsx"

const ThemesContext = createContext([])

export function ThemesProvider({ initialThemes, children }) {
  const [themes, setThemes] = useState(initialThemes)
  const { theme } = useSettings()

  useEffect(() => window.api.onThemesChanged(setThemes), [])

  useLayoutEffect(() => {
    applyCustomCss(themes.find((t) => t.id === theme)?.css ?? "")
  }, [themes, theme])

  return <ThemesContext.Provider value={themes}>{children}</ThemesContext.Provider>
}

//eslint-disable-next-line
export const useThemes = () => useContext(ThemesContext)
