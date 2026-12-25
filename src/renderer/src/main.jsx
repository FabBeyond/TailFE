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
import { applyCustomCss } from "./utils/customCss"

const [initialSettings, initialFolderSettings, customCss] = await Promise.all([
  window.api.loadSettings(),
  window.api.loadFolderSettings(),
  window.api.loadCustomCss()
])

const css = customCss.css.find((file) => file.name === initialSettings.theme + ".css")
if (css) applyCustomCss(css.css)

document.documentElement.dataset.platform = window.api.platform

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SettingsProvider initialSettings={initialSettings}>
      <FolderSettingsProvider initial={initialFolderSettings}>
        <TabsProvider startupPath={initialSettings.startupPath}>
          <UIProvider>
            <SearchProvider>
              <App />
            </SearchProvider>
          </UIProvider>
        </TabsProvider>
      </FolderSettingsProvider>
    </SettingsProvider>
  </StrictMode>
)
