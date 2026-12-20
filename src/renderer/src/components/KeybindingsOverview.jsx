import { Fragment } from "react/jsx-runtime"
import { useUI } from "../hooks/useUI"
import { XIcon } from "lucide-react"

const KEYBINDS = [
  {
    title: "Normal mode",
    bindings: [
      {
        key: "i",
        desc: "Insert mode"
      },
      {
        key: "v",
        desc: "Visual mode"
      },
      {
        key: "I",
        desc: "Focus address bar"
      },
      {
        key: ",",
        desc: "Decrease scale"
      },
      {
        key: ".",
        desc: "Increase scale"
      },
      {
        key: "<",
        desc: "Move back in history"
      },
      {
        key: ">",
        desc: "Move forward in history"
      },
      {
        key: "gg",
        desc: "Move cursor to first file"
      },
      {
        key: "G",
        desc: "Move cursor to last file"
      },
      {
        key: "gt",
        desc: "Open new tab"
      },
      {
        key: "gT",
        desc: "Close current tab"
      },
      {
        key: "dd",
        desc: "Delete selected file(s)"
      },
      {
        key: "H",
        desc: "Move to previous tab"
      },
      {
        key: "L",
        desc: "Move to next tab"
      },
      {
        key: "a",
        desc: "Create new folder"
      },
      {
        key: "h",
        desc: "Go to parent folder"
      },
      {
        key: "l",
        desc: "Open file/folder"
      },
      {
        key: "gp",
        desc: "Show properties"
      },
      {
        key: "gc",
        desc: "Show context menu"
      },
      {
        key: "gs",
        desc: "Show settings"
      },
      {
        key: "y",
        desc: "Copy file"
      },
      {
        key: "p",
        desc: "Paste file"
      },
      {
        key: "?",
        desc: "Show keybind overview"
      },
      {
        key: "F2",
        desc: "Rename selected file"
      },
      {
        key: "Enter",
        desc: "Open selected file/folder"
      },
      {
        key: "Escape",
        desc: "Clear selected files"
      }
    ]
  },
  {
    title: "Visual mode",
    bindings: [
      {
        key: "v",
        desc: "Normal mode"
      },
      {
        key: "Escape",
        desc: "Normal mode"
      },
      {
        key: "j",
        desc: "Expand selection downwards"
      },
      {
        key: "k",
        desc: "Expand selection upwards"
      },
      {
        key: "d",
        desc: "Delete selected files"
      },
      {
        key: "gg",
        desc: "Expand selection to first file"
      },
      {
        key: "G",
        desc: "Expand selection to last file"
      }
    ]
  }
]

function KeybindingsOverview() {
  const { keybindingsShown, setKeybindingsShown } = useUI()

  if (!keybindingsShown) return null

  return (
    <div
      className="properties-blocker"

      onClick={() => setKeybindingsShown(false)}
      style={{
        display: keybindingsShown ? "block" : "none",
        pointerEvents: keybindingsShown ? "auto" : "none"
      }}
    >
      <div
        className="modal properties-container"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "70vw" }}
      >
        <div className="modal-titlebar">
          <p>Keybinding List</p>
          <XIcon onClick={() => setKeybindingsShown(false)} className="close-button" />
        </div>
        <div className="keybinds-list">
          {KEYBINDS.map((category) => (
            <Fragment key={category.title}>
              <p>{category.title}</p>
              {category.bindings.map((kb) => (
                <div className="binding" key={kb.key}>
                  <p>{kb.key}</p>
                  <p>{kb.desc}</p>
                </div>
              ))}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}

export default KeybindingsOverview
