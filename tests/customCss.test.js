import { afterEach, describe, expect, it } from "vitest"
import { applyCustomCss } from "../src/renderer/src/utils/customCss.js"

const userStyles = () => document.querySelectorAll("style#user-css")

afterEach(() => userStyles().forEach((el) => el.remove()))

describe("applyCustomCss", () => {
  it("adds a style element with the css to the head", () => {
    applyCustomCss("body { color: red; }")
    const el = document.getElementById("user-css")
    expect(el.tagName).toBe("STYLE")
    expect(el.parentElement).toBe(document.head)
    expect(el.textContent).toBe("body { color: red; }")
  })

  it("replaces the css instead of adding another style element", () => {
    applyCustomCss("a { color: red; }")
    applyCustomCss("a { color: blue; }")
    expect(userStyles()).toHaveLength(1)
    expect(userStyles()[0].textContent).toBe("a { color: blue; }")
  })

  it("an empty string clears the custom css", () => {
    applyCustomCss("a { color: red; }")
    applyCustomCss("")
    expect(userStyles()).toHaveLength(1)
    expect(userStyles()[0].textContent).toBe("")
  })

  it("leaves other style elements alone", () => {
    const other = document.createElement("style")
    other.textContent = "p { margin: 0; }"
    document.head.append(other)
    applyCustomCss("a { color: red; }")
    expect(other.textContent).toBe("p { margin: 0; }")
    other.remove()
  })
})
