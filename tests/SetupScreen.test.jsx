import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import SetupScreen from "../src/renderer/src/components/Modals/SetupScreen.jsx"
import { SettingsProvider, useSettings } from "../src/renderer/src/hooks/useSettings.jsx"
import { mockApi } from "./helpers.js"

let settings

function Gate() {
  //eslint-disable-next-line
  settings = useSettings()
  return settings.completedSetup ? <p>App</p> : <SetupScreen />
}

function setup(initialSettings) {
  return render(
    <SettingsProvider initialSettings={initialSettings}>
      <Gate />
    </SettingsProvider>
  )
}

beforeEach(() => {
  mockApi({ saveSettings: vi.fn(), exists: vi.fn(async () => ({ success: true })) })
})

const next = () => fireEvent.click(screen.getByText("Next >"))
const back = () => fireEvent.click(screen.getByText("< Back"))
const finish = () => fireEvent.click(screen.getByText("Finish"))
const row = (label) => screen.getByText(label).closest(".settings-row")

function customize() {
  fireEvent.click(screen.getByText("Customize"))
}

describe("SetupScreen", () => {
  it("starts by asking how to set up, with Default selected", () => {
    setup()
    expect(screen.getByText("Let's set up TailFE for you")).toBeTruthy()
    expect(screen.getByText("Default").classList.contains("selected")).toBe(true)
    expect(screen.getByText("Customize").classList.contains("selected")).toBe(false)
  })

  it("has no back button on the first screen", () => {
    setup()
    expect(screen.queryByText("< Back")).toBeNull()
  })

  it("with Default selected, Finish completes setup straight away", () => {
    setup()
    finish()
    expect(settings.completedSetup).toBe(true)
    expect(screen.getByText("App")).toBeTruthy()
  })

  it("with Default selected, finishing keeps every other setting at its default", () => {
    setup()
    finish()
    const { completedSetup, DEFAULT_SETTINGS, updateSetting, ...rest } = settings
    //eslint-disable-next-line
    const { completedSetup: _, ...defaults } = DEFAULT_SETTINGS
    expect(completedSetup).toBe(true)
    expect(typeof updateSetting).toBe("function")
    expect(rest).toEqual(defaults)
  })

  it("choosing Customize offers Next instead of Finish", () => {
    setup()
    customize()
    expect(screen.getByText("Customize").classList.contains("selected")).toBe(true)
    expect(screen.queryByText("Finish")).toBeNull()
    expect(screen.getByText("Next >")).toBeTruthy()
  })

  it("Customize walks through startup path, confirmations and looks", () => {
    setup()
    customize()
    next()
    expect(screen.getByText("Choose a startup path")).toBeTruthy()
    next()
    expect(screen.getByText("Confirmations")).toBeTruthy()
    next()
    expect(screen.getByText("Looks")).toBeTruthy()
    expect(screen.getByText("Finish")).toBeTruthy()
  })

  it("does not complete setup before the last customize screen", () => {
    setup()
    customize()
    next()
    next()
    expect(settings.completedSetup).toBe(false)
  })

  it("Finish on the last customize screen completes setup", () => {
    setup()
    customize()
    next()
    next()
    next()
    finish()
    expect(settings.completedSetup).toBe(true)
    expect(screen.getByText("App")).toBeTruthy()
  })

  it("Back returns to the previous screen", () => {
    setup()
    customize()
    next()
    next()
    back()
    expect(screen.getByText("Choose a startup path")).toBeTruthy()
    back()
    expect(screen.getByText("Let's set up TailFE for you")).toBeTruthy()
  })

  it("remembers the chosen mode when going back to the first screen", () => {
    setup()
    customize()
    next()
    back()
    expect(screen.getByText("Customize").classList.contains("selected")).toBe(true)
  })

  it("switching back to Default on the first screen lets you finish right away", () => {
    setup()
    customize()
    next()
    back()
    fireEvent.click(screen.getByText("Default"))
    finish()
    expect(settings.completedSetup).toBe(true)
  })

  it("the startup path screen shows the current startup path", () => {
    setup({ startupPath: "/home/user" })
    customize()
    next()
    expect(row("Startup path").querySelector("input").value).toBe("/home/user")
  })

  it("the startup path screen saves a new path", async () => {
    setup()
    customize()
    next()
    const input = row("Startup path").querySelector("input")
    fireEvent.change(input, { target: { value: "/home/user" } })
    fireEvent.blur(input)
    await waitFor(() => expect(settings.startupPath).toBe("/home/user"))
  })

  it.each([
    ["Delete confirmation popup", "showDeleteConfirmation"],
    ["Execution confirmation popup", "showExecutionConfirmation"],
    ["Zip bomb warning popup", "showZipBombWarning"]
  ])("the confirmations screen toggles %s", (label, key) => {
    setup()
    customize()
    next()
    next()
    const before = settings[key]
    fireEvent.click(row(label).querySelector(".toggle-control"))
    expect(settings[key]).toBe(!before)
  })

  it.each([
    ["Show hidden files", "showDotFiles"],
    ["Darken hidden files", "darkenDotFiles"],
    ["Folders on top", "foldersOnTop"]
  ])("the looks screen toggles %s", (label, key) => {
    setup()
    customize()
    next()
    next()
    next()
    const before = settings[key]
    fireEvent.click(row(label).querySelector(".toggle-control"))
    expect(settings[key]).toBe(!before)
  })

  it("the looks screen sets the roundness", () => {
    setup()
    customize()
    next()
    next()
    next()
    fireEvent.change(row("Roundness").querySelector("input[type=range]"), {
      target: { value: "80" }
    })
    expect(settings.radiusPercent).toBe(80)
  })

  it("settings changed during setup are kept after finishing", () => {
    setup()
    customize()
    next()
    next()
    fireEvent.click(row("Delete confirmation popup").querySelector(".toggle-control"))
    next()
    finish()
    expect(settings.showDeleteConfirmation).toBe(false)
  })

  it("the reset button is disabled while a setting is at its default", () => {
    setup()
    customize()
    next()
    next()
    const reset = row("Delete confirmation popup").querySelector(".setting-right-side > svg")
    expect(reset.classList.contains("disabled")).toBe(true)
  })

  it("the reset button restores a changed setting to its default", () => {
    setup()
    customize()
    next()
    next()
    const r = row("Delete confirmation popup")
    fireEvent.click(r.querySelector(".toggle-control"))
    const reset = r.querySelector(".setting-right-side > svg")
    expect(reset.classList.contains("disabled")).toBe(false)
    fireEvent.click(reset)
    expect(settings.showDeleteConfirmation).toBe(true)
    expect(reset.classList.contains("disabled")).toBe(true)
  })
})
