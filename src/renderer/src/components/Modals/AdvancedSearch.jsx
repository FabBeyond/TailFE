import { XIcon } from "lucide-react"
import { useUI } from "../../hooks/useUI"
import { useEffect, useState } from "react"
import { useTabs } from "../../hooks/useTabs"
import { normalizePath } from "../../utils/paths"
import { showToast } from "../../utils/toast"
import { useSearch } from "../../hooks/useSearch"

function SearchFilters() {
  const { overlay, setOverlay } = useUI()
  const { activeTab, getPath } = useTabs()
  const { search } = useSearch()
  const [term, setTerm] = useState("")
  const [dir, setDir] = useState("")
  const [size, setSize] = useState([0, Infinity])
  const [invalidFields, setInvalidFields] = useState({
    term: true,
    dir: true,
    size0: true,
    size1: true
  })
  const [includes, setIncludes] = useState({ files: true, folders: true })

  const toggleInvalid = (field, valid) => setInvalidFields((prev) => ({ ...prev, [field]: valid }))
  const toggleIncludes = (field, include) => setIncludes((prev) => ({ ...prev, [field]: include }))

  useEffect(() => {
    //eslint-disable-next-line
    setDir(getPath(activeTab))
  }, [setDir, overlay, getPath, activeTab, term])

  if (overlay?.type !== "searchfilters") return null

  return (
    <div className="properties-blocker" onClick={() => setOverlay(null)}>
      <div
        className="modal properties-container"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "70vw" }}
      >
        <div className="modal-titlebar">
          <p>Advanced Search</p>
          <XIcon onClick={() => setOverlay(null)} className="close-button" />
        </div>
        <div className="adv-search-content">
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className={`adv-search-input ${invalidFields.term ? "" : "invalid"}`}
            placeholder="Search term"
          />
          <input
            value={dir}
            onChange={(e) => {
              setDir(e.target.value)
            }}
            className={`adv-search-input ${invalidFields.dir ? "" : "invalid"}`}
            onBlur={async () => {
              const path = normalizePath(dir)
              const result = await window.api.exists(path)
              if (result.error) {
                toggleInvalid("dir", false)
                return
              }
              toggleInvalid("dir", true)
            }}
          />
          <div className="adv-double-input">
            <input
              value={size[0]}
              onChange={(e) => {
                setSize((prev) => [e.target.value, prev[1]])
              }}
              onBlur={() => {
                if (isNaN(Number(size[0]))) toggleInvalid("size0", false)
                else toggleInvalid("size0", true)
              }}
              className={`adv-search-input ${invalidFields.size0 ? "" : "invalid"}`}
            />
            <input
              value={size[1]}
              onChange={(e) => {
                setSize((prev) => [prev[0], e.target.value])
              }}
              onBlur={() => {
                if (isNaN(Number(size[1]))) toggleInvalid("size1", false)
                else toggleInvalid("size1", true)
              }}
              className={`adv-search-input ${invalidFields.size1 ? "" : "invalid"}`}
            />
          </div>
          <div className="adv-includes">
            <label className="adv-checkbox">
              <p>Files</p>
              <input
                type="checkbox"
                onChange={(e) => toggleIncludes("files", e.target.checked)}
                checked={includes.files}
              />
            </label>
            <label className="adv-checkbox">
              <p>Folders</p>
              <input
                type="checkbox"
                onChange={(e) => toggleIncludes("folders", e.target.checked)}
                checked={includes.folders}
              />
            </label>
          </div>
          <button
            className="adv-search-button"
            onClick={async () => {
              // if (!invalidFields.dir) {
              //   toggleInvalid()
              //   showToast("Couldn't start search", "Target directory does not exist", "error")
              // } else if (term.trim() === "") {
              //   showToast("Couldn't start search", "Search term is empty", "warning")
              // } else {
              //   search(dir, term, { size: size })
              // }

              let invalid = false

              const path = normalizePath(dir)
              const result = await window.api.exists(path)
              if (result.error) {
                invalid = true
                toggleInvalid("dir", false)
              } else toggleInvalid("dir", true)

              if (isNaN(Number(size[0]))) {
                invalid = true
                toggleInvalid("size0", false)
              } else toggleInvalid("size0", true)
              if (isNaN(Number(size[1]))) {
                invalid = true
                toggleInvalid("size1", false)
              } else toggleInvalid("size1", true)

              if (term.trim() === "") {
                invalid = true
                toggleInvalid("term", false)
              } else toggleInvalid("term", true)

              if (invalid) {
                showToast("Couldn't start search", "At least one field has invalid input", "error")
                return
              }

              search(dir, term, {
                size: [Number(size[0]), Number(size[1])],
                includes: { folders: includes.folders, files: includes.files }
              })
            }}
          >
            Search
          </button>
        </div>
      </div>
    </div>
  )
}

export default SearchFilters
