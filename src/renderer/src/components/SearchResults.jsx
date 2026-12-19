import { useSearch } from "../hooks/useSearch"
import { useTabs } from "../hooks/useTabs"
import { removeLastPathElement } from "../utils/paths"

function SearchResults() {
  const { results, done } = useSearch()
  const { navigate, activeTab } = useTabs()

  if (!results.length) return null

  return (
    <div className="search-results">
      {results.map((r) => (
        <p
          key={r.path}
          onClick={() =>
            navigate(activeTab, r.isDirectory ? r.path : removeLastPathElement(r.path))
          }
        >
          {r.name}
        </p>
      ))}
      {!done && <p>Searching...</p>}
    </div>
  )
}

export default SearchResults
