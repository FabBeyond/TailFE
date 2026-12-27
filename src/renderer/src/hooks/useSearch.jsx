import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useUI } from "./useUI"
import { removeLastPathElement } from "../utils/paths"

const SearchContext = createContext(null)

function groupByParent(entries) {
  const groups = new Map()
  for (const entry of entries) {
    const parent = removeLastPathElement(entry.path)
    if (!groups.has(parent)) groups.set(parent, [])
    groups.get(parent).push(entry)
  }

  return groups
}

export function SearchProvider({ children }) {
  const [results, setResults] = useState([])
  const [done, setDone] = useState(true)
  const idRef = useRef(0)
  const [term, setTerm] = useState("")
  const { setOverlay } = useUI()

  const fillStats = useCallback((id, entries) => {
    for (const [parent, group] of groupByParent(entries)) {
      window.api
        .statEntries(
          parent,
          group.map((e) => e.name)
        )
        .then((stats) => {
          if (id !== idRef.current || !Array.isArray(stats)) return

          const byPath = new Map(group.map((e, i) => [e.path, stats[i]]))
          setResults((prev) =>
            prev.map((r) => (byPath.has(r.path) ? { ...r, ...byPath.get(r.path) } : r))
          )
        })
    }
  }, [])

  useEffect(
    () =>
      window.api.onSearchResults(({ id, entries, done }) => {
        if (id !== idRef.current) return
        if (entries.length) {
          setResults((prev) => [...prev, ...entries])
          fillStats(id, entries)
        }
        if (done) setDone(true)
      }),
    [setDone, fillStats]
  )

  const search = useCallback(
    (dir, term, advOptions) => {
      idRef.current++
      setTerm(term)
      setResults([])
      setDone(false)
      setOverlay({ type: "searchresults", adv: advOptions })
      window.api.search(idRef.current, dir, term)
    },
    [setDone, setOverlay]
  )

  const value = useMemo(() => ({ results, done, term, search }), [results, done, term, search])
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}

//eslint-disable-next-line
export const useSearch = () => useContext(SearchContext)
