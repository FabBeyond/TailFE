import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"

const SearchContext = createContext(null)

export function SearchProvider({ children }) {
  const [results, setResults] = useState([])
  const [done, setDone] = useState(true)
  const idRef = useRef(0)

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
      setResults([])
      setDone(false)
      window.api.search(idRef.current, dir, term)
    },
    [setDone]
  )

  const value = useMemo(() => ({ results, done, search }), [results, done, search])
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}

//eslint-disable-next-line
export const useSearch = () => useContext(SearchContext)
