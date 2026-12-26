import { useState } from "react"
import { useSettings } from "../../hooks/useSettings"
import { RotateCcw } from "lucide-react"
import { controls } from "./Settings"

const SCREENS = [Screen0, Screen1, Screen2, Screen3]

function SetupScreen() {
  const { updateSetting } = useSettings()
  const [curScreen, setCurScreen] = useState(0)
  const [selectedSetupMode, setSelectedSetupMode] = useState(0)

  const isLastScreen = selectedSetupMode === 0 || curScreen === SCREENS.length - 1

  const CurrentScreen = SCREENS[curScreen]
  return (
    <div className="setup-screen">
      <CurrentScreen
        selectedSetupMode={selectedSetupMode}
        setSelectedSetupMode={setSelectedSetupMode}
      />
      <div className="setup-move">
        {curScreen != 0 && (
          <button className="setup-move-button" onClick={() => setCurScreen(curScreen - 1)}>
            {"< Back"}
          </button>
        )}
        <button
          className="setup-move-button"
          onClick={() => {
            if (isLastScreen) updateSetting("completedSetup", true)
            setCurScreen(curScreen + 1)
          }}
        >
          {isLastScreen ? "Finish" : "Next >"}
        </button>
      </div>
    </div>
  )
}
function Screen0({ selectedSetupMode, setSelectedSetupMode }) {
  return (
    <>
      <p className="setup-start-title">{"Let's set up TailFE for you"}</p>
      <div className="setup-content">
        <button
          className={`split-button first ${selectedSetupMode == 0 ? "selected" : ""}`}
          onClick={() => setSelectedSetupMode(0)}
        >
          Default
        </button>
        <button
          className={`split-button second ${selectedSetupMode == 1 ? "selected" : ""}`}
          onClick={() => setSelectedSetupMode(1)}
        >
          Customize
        </button>
      </div>
    </>
  )
}
function Screen1() {
  return (
    <>
      <p className="setup-mid-title">Choose a startup path</p>
      <div className="setup-content">
        <SettingsRow
          setting={{
            key: "startupPath",
            label: "Startup Path",
            desc: "Path shown on startup",
            type: "path"
          }}
        />
      </div>
    </>
  )
}
function Screen2() {
  return (
    <>
      <p className="setup-mid-title">Confirmations</p>
      <div className="setup-content" style={{ gap: "20px" }}>
        <SettingsRow
          setting={{
            key: "showDeleteConfirmation",
            label: "Delete confirmation popup",
            desc: "Open a popup to confirm file deletion",
            type: "toggle"
          }}
        />
        <SettingsRow
          setting={{
            key: "showExecutionConfirmation",
            label: "Execution confirmation popup",
            desc: "Open a popup to confirm execution of files",
            type: "toggle"
          }}
        />
        <SettingsRow
          setting={{
            key: "showZipBombWarning",
            label: "Zip bomb warning popup",
            desc: "Show a warning before extracting potential zip bombs",
            type: "toggle"
          }}
        />
      </div>
    </>
  )
}
function Screen3() {
  return (
    <>
      <p className="setup-mid-title">Looks</p>
      <div className="setup-content" style={{ gap: "20px" }}>
        <SettingsRow
          setting={{
            key: "radiusPercent",
            label: "Roundness",
            desc: "Roundness of corners",
            min: 0,
            max: 100,
            unit: "px",
            type: "slider"
          }}
        />
        <SettingsRow
          setting={{
            key: "showDotFiles",
            label: "Show hidden files",
            desc: "Show dotfiles like .git or .config",
            type: "toggle"
          }}
        />
        <SettingsRow
          setting={{
            key: "darkenDotFiles",
            label: "Darken hidden files",
            desc: "Darken the text of hidden files",
            type: "toggle"
          }}
        />
        <SettingsRow
          setting={{
            key: "foldersOnTop",
            label: "Folders on top",
            desc: "Sort folders before files",
            type: "toggle"
          }}
        />
      </div>
    </>
  )
}

function SettingsRow({ setting }) {
  const { DEFAULT_SETTINGS, updateSetting, ...settings } = useSettings()

  if (setting.type === "label") {
    return <p className="settings-title">{setting.label}</p>
  }
  const Control = controls[setting.type]

  return (
    <div className="settings-row">
      <div className="setting-left-side">
        <p className="setting-label">{setting.label}</p>
        <p className="setting-desc">{setting.desc}</p>
      </div>
      <div className="setting-right-side">
        <Control setting={setting} />
        <RotateCcw
          onClick={() => updateSetting(setting.key, DEFAULT_SETTINGS[setting.key])}
          className={settings[setting.key] == DEFAULT_SETTINGS[setting.key] ? "disabled" : ""}
        />
      </div>
    </div>
  )
}

export default SetupScreen
