import { useEffect, useState } from "react"
import { useUI } from "../../hooks/useUI"
import { XIcon } from "lucide-react"

function OpenWith() {
  const { overlay, setOverlay } = useUI()
  const [apps, setApps] = useState(null)
  const path = overlay?.type === "openwith" ? overlay.path : null

  useEffect(() => {
    if (!path) return
    let cancelled = false
    //eslint-disable-next-line
    setApps(null)
    window.api.listApps(path).then((result) => {
      if (!cancelled) setApps(result.apps ?? [])
    })

    return () => {
      cancelled = true
    }
  }, [path])

  if (!path || !apps) return null

  return (
    <div className="properties-blocker" onClick={() => setOverlay(null)}>
      <div className="modal openwith-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-titlebar">
          <p>Open with</p>
          <XIcon onClick={() => setOverlay(null)} className="close-button" />
        </div>
        <div className="openwith-content">
          {apps.map((app) => (
            <p key={app.id} onClick={() => window.api.openWith(path, app.id)}>
              {app.name}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

export default OpenWith
