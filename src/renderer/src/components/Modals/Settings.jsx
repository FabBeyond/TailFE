import { useState } from "react"
import { PlusIcon, MinusIcon, XIcon, RotateCcw, ChevronUpIcon, TrashIcon } from "lucide-react"
import { useSettings } from "../../hooks/useSettings"
import { useUI } from "../../hooks/useUI"
import { normalizePath } from "../../utils/paths.js"
import { useThemes } from "../../hooks/useThemes.jsx"

const settingsSchema = [
  {
    id: "general",
    label: "General",
    settings: [
      { type: "label", label: "GENERAL" },
      {
        key: "startupPath",
        label: "Startup Path",
        desc: "Path shown on startup",
        type: "path"
      },
      { type: "label", label: "Popups" },
      {
        key: "showDeleteConfirmation",
        label: "Delete confirmation popup",
        desc: "Open a popup to confirm file deletion",
        type: "toggle"
      },
      {
        key: "showExecutionConfirmation",
        label: "Execution confirmation popup",
        desc: "Open a popup to confirm execution of files",
        type: "toggle"
      },
      {
        key: "showZipBombWarning",
        label: "Zip bomb warning popup",
        desc: "Show a warning before extracting potential zip bombs",
        type: "toggle"
      }
    ]
  },
  {
    id: "view",
    label: "View",
    settings: [
      { type: "label", label: "GENERAL" },
      {
        key: "mainZoom",
        label: "File List Zoom",
        desc: "Size of files in the file list",
        type: "number",
        min: 1,
        unit: "px"
      },
      {
        key: "radiusPercent",
        label: "Roundness",
        desc: "Roundness of corners",
        min: 0,
        max: 100,
        unit: "px",
        type: "slider"
      },
      { type: "label", label: "FILES" },
      {
        key: "showDotFiles",
        label: "Show hidden files",
        desc: "Show dotfiles like .git or .config",
        type: "toggle"
      },
      {
        key: "darkenDotFiles",
        label: "Darken hidden files",
        desc: "Darken the text of hidden files",
        type: "toggle"
      },
      {
        key: "foldersOnTop",
        label: "Folders on top",
        desc: "Sort folders before files",
        type: "toggle"
      },
      { type: "label", label: "TOPBAR" },
      {
        key: "longPathStyle",
        label: "Long Path Style",
        desc: "How long paths overflow in the address bar",
        type: "dropdown",
        options: [
          { id: "scroll", label: "Scroll" },
          { id: "ellipse", label: "Ellipse" }
        ]
      },
      { type: "label", label: "SIDEBAR" },
      // add sidebar stuff to toggle n shi
      {
        key: "typeExclusions",
        label: "Hidden filetypes",
        desc: "Hide files depending on their type",
        type: "exclusion"
      },
      { type: "label", label: "THEME" },
      {
        key: "theme",
        label: "Theme",
        desc: "Choose a custom app theme",
        type: "theme"
      }
    ]
  },
  {
    id: "misc",
    label: "Misc",
    settings: [
      { type: "label", label: "GENERAL" },
      {
        key: "completedSetup",
        label: "Completed settings setup",
        desc: "Wether the settings setup has been completed",
        type: "toggle"
      }
    ]
  }
]
//eslint-disable-next-line
export const controls = {
  toggle: ToggleControl,
  number: NumberControl,
  path: PathControl,
  slider: Slider,
  exclusion: ExclusionControl,
  dropdown: DropdownControl,
  theme: ThemeControl
}

function Settings() {
  const { overlay, setOverlay } = useUI()
  const [activeId, setActiveId] = useState(settingsSchema[0].id)
  const active = settingsSchema.find((c) => c.id === activeId)

  if (overlay?.type !== "settings") return null

  return (
    <div className="properties-blocker" onClick={() => setOverlay(null)}>
      <div>
        <div className="modal settings" onClick={(e) => e.stopPropagation()}>
          <div className="modal-titlebar">
            <p>Settings</p>
            <XIcon onClick={() => setOverlay(null)} className="close-button" />
          </div>
          <div className="settings-main-panel">
            <div className="categories">
              {settingsSchema.map((item) => (
                <p
                  className={activeId == item.id ? "selected-settings-cat" : ""}
                  key={item.id}
                  onClick={() => setActiveId(item.id)}
                >
                  {item.label}
                </p>
              ))}
            </div>
            <div className="settings-content">
              {active.settings.map((item, idx) => (
                <div key={item.key ?? idx}>
                  <SettingsRow setting={item} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function SettingsRow({ setting }) {
  const { DEFAULT_SETTINGS, updateSetting, ...settings } = useSettings()

  if (setting.type === "label") {
    return <p className="settings-title">{setting.label}</p>
  }
  const Control = controls[setting.type]
  const isDefault =
    JSON.stringify(settings[setting.key]) === JSON.stringify(DEFAULT_SETTINGS[setting.key])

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
          className={isDefault ? "disabled" : ""}
        />
      </div>
    </div>
  )
}

function ThemeControl({ setting }) {
  const themes = useThemes()
  const options = [{ id: "", label: "Default" }, ...themes.map((t) => ({ id: t.id, label: t.id }))]

  return <DropdownControl setting={{ ...setting, options }} />
}
function DropdownControl({ setting }) {
  const { updateSetting, ...settings } = useSettings()

  return (
    <div className="dropdown-control">
      <select
        value={settings[setting.key] ?? ""}
        onChange={(e) => updateSetting(setting.key, e.target.value)}
      >
        {setting.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function ExclusionControl() {
  const { updateSetting, ...settings } = useSettings()
  const curTypeExclusions = settings["typeExclusions"]?.filter((te) => te !== "")

  const [open, setOpen] = useState(true)
  const [drafts, setDrafts] = useState(curTypeExclusions)
  const [lastInput, setLastInput] = useState("")

  const [seen, setSeen] = useState(settings.typeExclusions)
  if (settings.typeExclusions !== seen) {
    setSeen(settings.typeExclusions)
    setDrafts(curTypeExclusions)
  }

  const update = (newDrafts) => {
    updateSetting("typeExclusions", newDrafts)
  }
  const updateDrafts = (idx, draft) => {
    const newDrafts = [...drafts]
    newDrafts[idx] = draft
    setDrafts(newDrafts)
    return newDrafts
  }

  return (
    <div className={`exclusion-control ${open ? "open" : ""}`}>
      <ChevronUpIcon onClick={() => setOpen(!open)} />
      {open && (
        <>
          {curTypeExclusions.map((_, idx) => (
            <div key={idx}>
              <input
                value={drafts[idx]}
                onChange={(e) => updateDrafts(idx, e.target.value)}
                onBlur={() => {
                  const newDrafts = drafts.filter((draft) => draft !== "")
                  if (newDrafts.length === 0) newDrafts.push("")

                  setDrafts(newDrafts)
                  update(newDrafts)
                }}
              />
              <TrashIcon
                onClick={() => {
                  const newDrafts = drafts.filter((draft) => draft !== "")
                  newDrafts.splice(idx, 1)
                  if (newDrafts.length === 0) newDrafts.push("")

                  setDrafts(newDrafts)
                  update(newDrafts)
                }}
              />
            </div>
          ))}
          <input
            value={lastInput}
            onChange={(e) => setLastInput(e.target.value)}
            onBlur={() => {
              if (lastInput === "") return

              const newDrafts = updateDrafts(drafts.length, lastInput)
              setLastInput("")
              update(newDrafts)
            }}
          />
        </>
      )}
    </div>
  )
}

function PathControl({ setting }) {
  const { updateSetting, ...settings } = useSettings()
  const [draft, setDraft] = useState(null)
  const [invalidPath, setInvalidPath] = useState(false)
  const shownValue = draft ?? settings[setting.key]

  return (
    <div className="path-control">
      <input
        className={invalidPath ? "invalid" : ""}
        value={shownValue}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={async () => {
          if (draft === null) return

          const path = normalizePath(draft)
          const result = await window.api.exists(path)
          if (result.error) {
            setInvalidPath(true)
            return
          }
          setInvalidPath(false)
          updateSetting(setting.key, path)
          setDraft(null)
        }}
      />
    </div>
  )
}

function Slider({ setting }) {
  const { updateSetting, ...settings } = useSettings()
  const saved = settings[setting.key]

  return (
    <div className="slider-control">
      <input
        type="range"
        value={saved}
        min={setting.min}
        max={setting.max}
        onChange={(e) => updateSetting(setting.key, e.target.valueAsNumber)}
      />
    </div>
  )
}

function ToggleControl({ setting }) {
  const { updateSetting, ...settings } = useSettings()
  const isOn = Boolean(settings[setting.key])

  return (
    <button
      className={`toggle-control ${isOn ? "on" : ""}`}
      onClick={() => updateSetting(setting.key, !isOn)}
    >
      <div className="toggle-thumb" />
    </button>
  )
}
function NumberControl({ setting }) {
  const { updateSetting, ...settings } = useSettings()
  const saved = settings[setting.key]
  const [draft, setDraft] = useState(null)
  const shownValue = draft ?? saved

  const min = setting.min ?? -Infinity
  const max = setting.max ?? Infinity

  const commit = (value) => {
    const clamped = Math.max(min, Math.min(value, max))
    setDraft(null)
    updateSetting(setting.key, clamped)
  }

  return (
    <div className="number-control">
      <button
        onClick={() => commit(shownValue - 1)}
        className={shownValue <= min ? "off disabled" : ""}
      >
        <MinusIcon />
      </button>
      <input
        type="text"
        value={shownValue}
        onChange={(e) => {
          const newValue = Number(e.target.value)
          if (!isNaN(newValue)) setDraft(newValue)
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter") {
            e.target.blur()
          }
        }}
        onBlur={(e) => commit(Number(e.target.value))}
      ></input>
      {setting.unit && <p>{setting.unit}</p>}

      <button
        onClick={() => commit(shownValue + 1)}
        className={shownValue >= max ? "off disabled" : ""}
      >
        <PlusIcon />
      </button>
    </div>
  )
}

export default Settings
