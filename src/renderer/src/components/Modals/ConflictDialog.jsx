import { XIcon } from "lucide-react"
import { useUI } from "../../hooks/useUI"
import { rename } from "../../utils/fileActions"
import { useTabs } from "../../hooks/useTabs"

function ConflictDialog() {
  const { overlay, setOverlay } = useUI()
  const { refresh, setSelectedFiles, setCursor } = useTabs()

  if (overlay?.type !== "conflict") return null

  return (
    <div className="properties-blocker" onClick={() => setOverlay(null)}>
      <div>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-titlebar">
            <p>Conflict</p>
            <XIcon onClick={() => setOverlay(null)} className="close-button" />
          </div>
          <div className="conflict-content">
            <p className="conflict-title">
              {`"${overlay.newPath.split("/").pop()}"`} already exists
            </p>
            <p className="conflict-subtitle">Replacing it will overwrite the existing file.</p>
            <div className="conflict-btns">
              <button
                className="replace"
                onClick={async () => {
                  const result = await rename(overlay.oldPath, overlay.newPath, refresh, {
                    force: true
                  })
                  setOverlay(null)
                  if (!result) return

                  setSelectedFiles([overlay.newPath])
                  setCursor(overlay.newPath)
                }}
              >
                Replace
              </button>
              <button
                onClick={async () => {
                  const uniquePath = await window.api.getUniquePath(overlay.newPath)
                  const result = await rename(overlay.oldPath, uniquePath, refresh)

                  if (!result) return

                  setSelectedFiles([uniquePath])
                  setCursor(uniquePath)
                  setOverlay(null)
                }}
              >
                Keep both
              </button>
              <button onClick={() => setOverlay(null)}>Skip</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ConflictDialog
