import { describe, expect, it } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import Settings from "../src/renderer/src/components/Modals/Settings.jsx"
import { SettingsProvider, useSettings } from "../src/renderer/src/hooks/useSettings.jsx"
import { UIProvider, useUI } from "../src/renderer/src/hooks/useUI.jsx"
import { OpenOverlay, SETTINGS_OVERLAY } from "./helpers.js"

function StoredZoom() {
  const { mainZoom } = useSettings()
  return <output data-testid="stored">{mainZoom}</output>
}

// mainZoom (File List Zoom) starts at 20 and has min: 1
function setup() {
  const { container } = render(
    <SettingsProvider>
      <UIProvider>
        <OpenOverlay overlay={SETTINGS_OVERLAY} />
        <Settings />
        <StoredZoom />
      </UIProvider>
    </SettingsProvider>
  )
  fireEvent.click(screen.getByText("View"))

  const control = container.querySelector(".number-control")
  const [minus, plus] = control.querySelectorAll("button")
  return { input: control.querySelector("input"), minus, plus }
}
const stored = () => screen.getByTestId("stored").textContent

describe("section headings", () => {
  it.each(["General", "View", "Misc"])("every heading in %s has a text", (tab) => {
    const { container } = render(
      <SettingsProvider>
        <UIProvider>
          <OpenOverlay overlay={SETTINGS_OVERLAY} />
          <Settings />
        </UIProvider>
      </SettingsProvider>
    )
    fireEvent.click(screen.getAllByText(tab)[0])
    const titles = [...container.querySelectorAll(".settings-title")]
    expect(titles.length).toBeGreaterThan(0)
    for (const title of titles) expect(title.textContent).not.toBe("")
  })
})

describe("NumberControl", () => {
  it("shows the current setting", () => {
    const { input } = setup()
    expect(input.value).toBe("20")
  })

  it("+ and - change the setting", () => {
    const { plus, minus } = setup()
    fireEvent.click(plus)
    expect(stored()).toBe("21")
    fireEvent.click(minus)
    fireEvent.click(minus)
    expect(stored()).toBe("19")
  })

  it("- stops at min", () => {
    const { input, minus } = setup()
    fireEvent.change(input, { target: { value: "2" } })
    fireEvent.blur(input)

    fireEvent.click(minus)
    fireEvent.click(minus)

    expect(stored()).toBe("1")
    expect(input.value).toBe("1")
  })

  it("never stores a typed value below min", () => {
    const { input } = setup()

    fireEvent.change(input, { target: { value: "-5" } })
    expect(stored()).not.toBe("-5")

    fireEvent.blur(input)
    expect(stored()).toBe("1")
    expect(input.value).toBe("1")
  })
})

describe("visibility", () => {
  function UIState() {
    const { overlay } = useUI()
    return <output data-testid="overlay">{JSON.stringify(overlay)}</output>
  }

  it("renders nothing until settings are opened", () => {
    const { container } = render(
      <SettingsProvider>
        <UIProvider>
          <Settings />
        </UIProvider>
      </SettingsProvider>
    )
    expect(container.querySelector(".settings")).toBeNull()
  })

  it("the close button closes it", () => {
    const { container } = render(
      <SettingsProvider>
        <UIProvider>
          <OpenOverlay overlay={SETTINGS_OVERLAY} />
          <Settings />
          <UIState />
        </UIProvider>
      </SettingsProvider>
    )
    fireEvent.click(container.querySelector(".settings .close-button"))
    expect(screen.getByTestId("overlay").textContent).toBe("null")
    expect(container.querySelector(".settings")).toBeNull()
  })
})
