import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useUI } from "./useUI"

const SearchContext = createContext(null)

export function SearchProvider({ children }) {
  const [results, setResults] = useState([])
  const [done, setDone] = useState(true)
  const idRef = useRef(0)
  const [term, setTerm] = useState("")
  const { setSearchResultsOpen } = useUI()

  useEffect(
    () =>
      window.api.onSearchResults(({ id, entries, done }) => {
        if (id !== idRef.current) return
        if (entries.length) setResults((prev) => [...prev, ...entries])
        if (done) setDone(true)
      }),
    [setDone]
  )

  const search = useCallback(
    (dir, term) => {
      idRef.current++
      setTerm(term)
      setResults([])
      setDone(false)
      setSearchResultsOpen(true)
      window.api.search(idRef.current, dir, term)
    },
    [setDone, setSearchResultsOpen]
  )

  const value = useMemo(() => ({ results, done, term, search }), [results, done, term, search])
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}

//eslint-disable-next-line
export const useSearch = () => useContext(SearchContext)
