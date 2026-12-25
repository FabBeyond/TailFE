import "./assets/main.css"
import "@fontsource-variable/ibm-plex-sans"

import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import { SettingsProvider } from "./hooks/useSettings"
import { TabsProvider } from "./hooks/useTabs"
import { UIProvider } from "./hooks/useUI"
import { FolderSettingsProvider } from "./hooks/useFolderSettings"
import { SearchProvider } from "./hooks/useSearch"
import { ThemesProvider } from "./hooks/useThemes"

const [initialSettings, initialFolderSettings, initialThemes] = await Promise.all([
  window.api.loadSettings(),
  window.api.loadFolderSettings(),
  window.api.listThemes().then((r) => r.themes ?? [])
])
document.documentElement.dataset.platform = window.api.platform

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SettingsProvider initialSettings={initialSettings}>
      <ThemesProvider initialThemes={initialThemes}>
        <FolderSettingsProvider initial={initialFolderSettings}>
          <TabsProvider startupPath={initialSettings.startupPath}>
            <UIProvider>
              <SearchProvider>
                <App />
              </SearchProvider>
            </UIProvider>
          </TabsProvider>
        </FolderSettingsProvider>
      </ThemesProvider>
    </SettingsProvider>
  </StrictMode>
)
