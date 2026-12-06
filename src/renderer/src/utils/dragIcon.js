const SIZE = 40
const ICON = 32
const RADIUS = 10

export const badgeText = (count) => (count > 99 ? "99+" : String(count))

export async function makeDragIcon(svg, count) {
  const scale = window.devicePixelRatio || 1
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = Math.round(SIZE * scale)
  const ctx = canvas.getContext("2d")
  ctx.scale(scale, scale)

  if (svg) {
    const clone = svg.cloneNode(true)
    clone.setAttribute("width", ICON)
    clone.setAttribute("height", ICON)
    clone.setAttribute("color", getComputedStyle(svg).color)
    const img = new Image()
    img.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(clone))
    await img.decode()
    ctx.drawImage(img, 0, SIZE - ICON, ICON, ICON)
  }

  if (count > 1) {
    const vars = getComputedStyle(document.documentElement)
    ctx.fillStyle = vars.getPropertyValue("--accent").trim()
    ctx.beginPath()
    ctx.arc(SIZE - RADIUS, RADIUS, RADIUS, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = vars.getPropertyValue("--background").trim()
    ctx.font = `bold ${count > 99 ? 8 : 11}px sans-serif`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(badgeText(count), SIZE - RADIUS, RADIUS + 0.5)
  }
  return { data: canvas.toDataURL("image/png"), scale }
}
