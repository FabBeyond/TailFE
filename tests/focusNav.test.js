import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { stubOffsetParent } from "./helpers.js"
import { moveFocusWithin } from "../src/renderer/src/utils/focusNav.js"

let restore
beforeAll(() => (restore = stubOffsetParent()))
afterAll(() => restore())

let box
beforeEach(() => {
  document.body.innerHTML = `
    <button id="outside">outside</button>
    <div id="box">
      <button id="a">a</button>
      <button id="b">b</button>
      <button id="c">c</button>
    </div>`
  box = document.getElementById("box")
})

const focused = () => document.activeElement.id
const focus = (id) => document.getElementById(id).focus()

describe("moveFocusWithin", () => {
  it("moves to the next and previous element", () => {
    focus("b")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("c")
    moveFocusWithin(box, -1)
    moveFocusWithin(box, -1)
    expect(focused()).toBe("a")
  })

  it("stops at both ends instead of wrapping", () => {
    focus("c")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("c")
    focus("a")
    moveFocusWithin(box, -1)
    expect(focused()).toBe("a")
  })

  it("starts at the first element going forward when focus is outside", () => {
    focus("outside")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("a")
  })

  it("starts at the last element going back when focus is outside", () => {
    focus("outside")
    moveFocusWithin(box, -1)
    expect(focused()).toBe("c")
  })

  it("works for large jumps like gg/G would use", () => {
    focus("b")
    moveFocusWithin(box, Infinity)
    expect(focused()).toBe("c")
    moveFocusWithin(box, -Infinity)
    expect(focused()).toBe("a")
  })

  it("skips disabled buttons", () => {
    document.getElementById("b").disabled = true
    focus("a")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("c")
  })

  it("skips hidden elements", () => {
    document.getElementById("b").style.display = "none"
    focus("a")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("c")
  })

  it("skips elements inside a hidden parent", () => {
    box.innerHTML = `<button id="a">a</button><div hidden><button id="b">b</button></div><button id="c">c</button>`
    focus("a")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("c")
  })

  it("includes links, inputs and tabindex elements but not tabindex=-1", () => {
    box.innerHTML = `
      <a id="link" href="#">link</a>
      <div id="skip" tabindex="-1">skip</div>
      <input id="input" />
      <div id="tab" tabindex="0">tab</div>`
    focus("outside")
    const order = []
    for (let i = 0; i < 3; i++) {
      moveFocusWithin(box, 1)
      order.push(focused())
    }
    expect(order).toEqual(["link", "input", "tab"])
  })

  it("does nothing without a container", () => {
    focus("a")
    expect(() => moveFocusWithin(null, 1)).not.toThrow()
    expect(focused()).toBe("a")
  })

  it("does nothing in a container without focusable elements", () => {
    box.innerHTML = "<p>nothing here</p>"
    focus("outside")
    moveFocusWithin(box, 1)
    expect(focused()).toBe("outside")
  })
})
