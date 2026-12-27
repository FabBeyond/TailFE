import { useSearch } from "../../hooks/useSearch"
import { useSettings } from "../../hooks/useSettings"
import { useTabs } from "../../hooks/useTabs"
import { FolderIcon, LinkIcon, XIcon } from "lucide-react"
import { getFileIcon } from "../../utils/fileIcons.js"
import { createElement } from "react"
import { removeLastPathElement } from "../../utils/paths.js"
import { useUI } from "../../hooks/useUI.jsx"

function SearchResults() {
  const { results, done, term } = useSearch()
  const { darkenDotFiles } = useSettings()
  const { navigate, activeTab } = useTabs()
  const { overlay, setOverlay } = useUI()

  if (overlay?.type !== "searchresults") return null
  const style = !results.length
    ? { display: "flex", alignItems: "center", justifyContent: "center" }
    : {}

  const isAdv = overlay.adv !== null

  let files = results
  if (isAdv) {
    const adv = overlay.adv

    if (adv.size !== null) {
      files = files.filter(
        (file) => file.size !== null && file.size >= adv.size[0] && file.size <= adv.size[1]
      )
    }

    if (!adv.includes.folders) files = files.filter((file) => !file.isDirectory)
    if (!adv.includes.files) files = files.filter((file) => file.isDirectory)
  }

  return (
    <div className="properties-blocker" onClick={() => setOverlay(null)}>
      <div
        className="modal properties-container"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "70vw" }}
      >
        <div className="modal-titlebar">
          <p>Search Results</p>
          <XIcon onClick={() => setOverlay(null)} className="close-button" />
        </div>
        <div className="search-results" style={style}>
          {files.length ? (
            <>
              {files.map((r) => (
                <Result
                  key={r.path}
                  file={r}
                  darkenDotFiles={darkenDotFiles}
                  term={term}
                  navigate={navigate}
                  activeTab={activeTab}
                />
              ))}
              {!done && <p>Searching...</p>}
            </>
          ) : (
            <>
              {!done ? (
                <p className="search-res-preview">{"Searching..."}</p>
              ) : (
                <p className="search-res-preview">No results found.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Result({ file, darkenDotFiles, term, activeTab, navigate }) {
  return (
    <div
      className={`file search-res-file ${file.name.startsWith(".") && darkenDotFiles ? "dotfile" : ""}`}
      data-context="search-result"
      onClick={() => {
        navigate(activeTab, file.isDirectory ? file.path : removeLastPathElement(file.path))
      }}
    >
      <button>
        <div className="file-name">
          <div className="file-icon">
            {file.isDirectory ? <FolderIcon /> : createElement(getFileIcon(file.name))}
            {file.symlink && <LinkIcon className="file-badge" />}
          </div>
          <FilePath
            name={file.path}
            isDirectory={file.isDirectory}
            start={file.path.length - file.name.length + file.name.indexOf(term)}
            length={term.length}
          />
        </div>
      </button>
    </div>
  )
}

function splitName(name, isDirectory) {
  const dot = name.lastIndexOf(".")
  if (isDirectory || dot <= 0) return [name, ""]
  const cut = Math.max(0, dot - 4)
  return [name.slice(0, cut), name.slice(cut)]
}
function FilePath({ name, isDirectory, start, length }) {
  const [head, tail] = splitName(name, isDirectory)

  const highlight = (text, offset) => {
    const from = Math.min(Math.max(start - offset, 0), text.length)
    const to = Math.min(Math.max(start + length - offset, 0), text.length)
    if (to < +from) return text

    return (
      <>
        {text.slice(0, from)}
        <span className="insert-typed">{text.slice(from, to)}</span>
        {text.slice(to)}
      </>
    )
  }

  return (
    <p className="name" title={name}>
      <span className="name-head">{highlight(head, 0)}</span>
      <span className="name-tail">{highlight(tail, head.length)}</span>
    </p>
  )
}

export default SearchResults
