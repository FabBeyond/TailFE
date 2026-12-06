const WIDTH = 150
const HEIGHT = 40
const INSET = 6
const ICON = 28
const RADIUS = 8
const FONT_SIZE = 13
const ELLIPSIS = "…"

export const badgeText = (count) => (count > 99 ? "99+" : String(count))

export function fitName(name, maxWidth, measure) {
  if (measure(name) <= maxWidth) return name

  const dot = name.lastIndexOf(".")
  const tail = dot > 0 ? name.slice(Math.max(0, dot - 4)) : ""
  let head = name.slice(0, name.length - tail.length)

  if (measure(ELLIPSIS + tail) > maxWidth) {
    head = name
    while (head && measure(head + ELLIPSIS) > maxWidth) head = head.slice(0, -1)
    return head + ELLIPSIS
  }
  while (head && measure(head + ELLIPSIS + tail) > maxWidth) head = head.slice(0, -1)
  return head + ELLIPSIS + tail
}

async function drawSvg(ctx, svg, x, y) {
  const clone = svg.cloneNode(true)
  clone.setAttribute("width", ICON)
  clone.setAttribute("height", ICON)
  clone.setAttribute("color", getComputedStyle(svg).color)
  const img = new Image()
  img.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(clone))
  await img.decode()
  ctx.drawImage(img, x, y, ICON, ICON)
}

export async function makeDragIcon(svg, count, name) {
  const scale = window.devicePixelRatio || 1
  const vars = getComputedStyle(document.documentElement)
  const color = (variable) => vars.getPropertyValue(variable).trim()

  const canvas = document.createElement("canvas")
  canvas.width = Math.round(WIDTH * scale)
  canvas.height = Math.round(HEIGHT * scale)
  const ctx = canvas.getContext("2d")
  ctx.scale(scale, scale)

  ctx.fillStyle = color("--menus")
  ctx.strokeStyle = color("--border-raised")
  ctx.beginPath()
  ctx.roundRect(INSET + 0.5, 0.5, WIDTH - 2 * INSET - 1, HEIGHT - 1, RADIUS)
  ctx.fill()
  ctx.stroke()

  const iconX = INSET + 6
  if (svg) await drawSvg(ctx, svg, iconX, (HEIGHT - ICON) / 2)

  const textX = iconX + ICON + 6
  ctx.font = `${FONT_SIZE}px ${getComputedStyle(document.body).fontFamily}`
  ctx.fillStyle = color("--text-color")
  ctx.textBaseline = "middle"
  const maxWidth = WIDTH - INSET - 6 - textX
  ctx.fillText(
    fitName(name, maxWidth, (text) => ctx.measureText(text).width),
    textX,
    HEIGHT / 2
  )

  if (count > 1) {
    const r = 8
    const cx = iconX + ICON - 2
    const cy = r + 1
    ctx.fillStyle = color("--accent")
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color("--background")
    ctx.font = `bold ${count > 99 ? 7 : 10}px sans-serif`
    ctx.textAlign = "center"
    ctx.fillText(badgeText(count), cx, cy + 0.5)
  }

  return { data: canvas.toDataURL("image/png"), scale }
}
