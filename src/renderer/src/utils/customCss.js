export function applyCustomCss(css) {
  console.log(css)
  let el = document.getElementById("user-css")
  if (!el) {
    el = document.createElement("style")
    el.id = "user-css"
    document.head.append(el)
  }
  el.textContent = css
}
