import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { ThemesProvider, useThemes } from "../src/renderer/src/hooks/useThemes.jsx"
import { SettingsProvider, useSettings } from "../src/renderer/src/hooks/useSettings.jsx"
import { mockApi } from "./helpers.js"

const DARK = { id: "dark", name: "Dark", css: ":root { --bg: black; }" }
const LIGHT = { id: "light", name: "Light", css: ":root { --bg: white; }" }

let themesChanged, unsubscribe

beforeEach(() => {
  unsubscribe = vi.fn()
  mockApi({
    saveSettings: vi.fn(),
    onThemesChanged: vi.fn((cb) => {
      themesChanged = cb
      return unsubscribe
    })
  })
})

afterEach(() => document.getElementById("user-css")?.remove())

function ThemeList() {
  const themes = useThemes()
  return <output data-testid="themes">{themes.map((t) => t.id).join(",")}</output>
}

function PickTheme({ id, label }) {
  const { updateSetting } = useSettings()
  return <button onClick={() => updateSetting("theme", id)}>{label}</button>
}

function setup({ theme = null, themes = [DARK, LIGHT] } = {}) {
  return render(
    <SettingsProvider initialSettings={{ theme }}>
      <ThemesProvider initialThemes={themes}>
        <ThemeList />
        <PickTheme id="light" label="pick light" />
        <PickTheme id={null} label="unset theme" />
      </ThemesProvider>
    </SettingsProvider>
  )
}

const appliedCss = () => document.getElementById("user-css")?.textContent

describe("ThemesProvider", () => {
  it("provides the initial themes", () => {
    setup()
    expect(screen.getByTestId("themes").textContent).toBe("dark,light")
  })

  it("applies the css of the selected theme", () => {
    setup({ theme: "dark" })
    expect(appliedCss()).toBe(DARK.css)
  })

  it("applies no css when no theme is selected", () => {
    setup()
    expect(appliedCss()).toBe("")
  })

  it("applies no css when the selected theme does not exist", () => {
    setup({ theme: "gone" })
    expect(appliedCss()).toBe("")
  })

  it("applies the new css when another theme is picked", () => {
    setup({ theme: "dark" })
    fireEvent.click(screen.getByText("pick light"))
    expect(appliedCss()).toBe(LIGHT.css)
  })

  it("clears the css when the theme is unset", () => {
    setup({ theme: "dark" })
    fireEvent.click(screen.getByText("unset theme"))
    expect(appliedCss()).toBe("")
  })

  it("updates the list when the themes change on disk", () => {
    setup()
    act(() => themesChanged([LIGHT]))
    expect(screen.getByTestId("themes").textContent).toBe("light")
  })

  it("reapplies the selected theme when its css changes on disk", () => {
    setup({ theme: "dark" })
    act(() => themesChanged([{ ...DARK, css: ":root { --bg: navy; }" }]))
    expect(appliedCss()).toBe(":root { --bg: navy; }")
  })

  it("clears the css when the selected theme is removed on disk", () => {
    setup({ theme: "dark" })
    act(() => themesChanged([LIGHT]))
    expect(appliedCss()).toBe("")
  })

  it("stops listening for theme changes on unmount", () => {
    const { unmount } = setup()
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })
})

describe("useThemes", () => {
  it("returns an empty list outside a ThemesProvider", () => {
    render(<ThemeList />)
    expect(screen.getByTestId("themes").textContent).toBe("")
  })
})
