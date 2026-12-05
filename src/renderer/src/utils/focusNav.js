const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

export function moveFocusWithin(container, delta) {
  if (!container) return

  const items = [...container.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
  if (items.length === 0) return

  const current = items.indexOf(document.activeElement)
  const next = current === -1 ? (delta > 0 ? 0 : items.length - 1) : current + delta

  items[Math.max(0, Math.min(next, items.length - 1))].focus()
}
