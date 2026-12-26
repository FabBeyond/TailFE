import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import Settings from "../src/renderer/src/components/Modals/Settings.jsx"
import { SettingsProvider, useSettings } from "../src/renderer/src/hooks/useSettings.jsx"
import { UIProvider } from "../src/renderer/src/hooks/useUI.jsx"
import { OpenOverlay, SETTINGS_OVERLAY } from "./helpers.js"

function StoredExclusions() {
  const { typeExclusions } = useSettings()
  return <output data-testid="stored">{JSON.stringify(typeExclusions)}</output>
}

function setup(typeExclusions) {
  const initialSettings = typeExclusions ? { typeExclusions } : undefined
  const { container } = render(
    <SettingsProvider initialSettings={initialSettings}>
      <UIProvider>
        <OpenOverlay overlay={SETTINGS_OVERLAY} />
        <Settings />
        <StoredExclusions />
      </UIProvider>
    </SettingsProvider>
  )
  fireEvent.click(screen.getByText("View"))

  const control = container.querySelector(".exclusion-control")
  const rows = () => [...control.querySelectorAll(":scope > div")]
  const rowInputs = () => rows().map((row) => row.querySelector("input"))
  const trash = (idx) => rows()[idx].querySelector("svg")
  const addInput = () => control.querySelector(":scope > input")
  const chevron = control.querySelector(":scope > svg")
  const reset = () => control.parentElement.querySelector(".lucide-rotate-ccw")
  return { control, rows, rowInputs, trash, addInput, chevron, reset }
}

const stored = () => JSON.parse(screen.getByTestId("stored").textContent)
const values = (inputs) => inputs.map((input) => input.value)

function add(addInput, value) {
  fireEvent.change(addInput, { target: { value } })
  fireEvent.blur(addInput)
}

function edit(input, value) {
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}

describe("ExclusionControl", () => {
  beforeEach(() => {
    vi.spyOn(console, "clear").mockImplementation(() => {})
    vi.spyOn(console, "log").mockImplementation(() => {})
  })

  it("shows no rows with the default setting", () => {
    const { rows, addInput } = setup()
    expect(rows()).toHaveLength(0)
    expect(addInput().value).toBe("")
  })

  it("shows the saved exclusions", () => {
    const { rowInputs } = setup([".git", "node_modules"])
    expect(values(rowInputs())).toEqual([".git", "node_modules"])
  })

  it("ignores empty saved entries", () => {
    const { rowInputs } = setup(["", ".git", ""])
    expect(values(rowInputs())).toEqual([".git"])
  })

  it("collapses and expands with the chevron", () => {
    const { control, chevron, addInput } = setup([".git"])
    expect(control.classList.contains("open")).toBe(true)

    fireEvent.click(chevron)
    expect(control.classList.contains("open")).toBe(false)
    expect(addInput()).toBeNull()

    fireEvent.click(chevron)
    expect(control.classList.contains("open")).toBe(true)
    expect(addInput()).not.toBeNull()
  })

  describe("adding", () => {
    it("saves the new entry on blur and shows it as a row", () => {
      const { rowInputs, addInput } = setup([".git"])
      add(addInput(), "node_modules")

      expect(stored()).toEqual([".git", "node_modules"])
      expect(values(rowInputs())).toEqual([".git", "node_modules"])
    })

    it("clears the add input after saving", () => {
      const { addInput } = setup()
      add(addInput(), ".git")
      expect(addInput().value).toBe("")
    })

    it("adds the first entry to the default setting", () => {
      const { rowInputs, addInput } = setup()
      add(addInput(), ".git")

      expect(stored()).toEqual([".git"])
      expect(values(rowInputs())).toEqual([".git"])
    })

    it("adds several entries in a row", () => {
      const { rowInputs, addInput } = setup()
      add(addInput(), ".git")
      add(addInput(), "node_modules")
      add(addInput(), ".cache")

      expect(stored()).toEqual([".git", "node_modules", ".cache"])
      expect(values(rowInputs())).toEqual([".git", "node_modules", ".cache"])
    })

    it("does nothing when blurred empty", () => {
      const { rows, addInput } = setup([".git"])
      fireEvent.blur(addInput())

      expect(stored()).toEqual([".git"])
      expect(rows()).toHaveLength(1)
    })
  })

  describe("editing", () => {
    it("shows typed text before blur without saving it", () => {
      const { rowInputs } = setup([".git"])
      fireEvent.change(rowInputs()[0], { target: { value: ".svn" } })

      expect(rowInputs()[0].value).toBe(".svn")
      expect(stored()).toEqual([".git"])
    })

    it("saves the edit on blur", () => {
      const { rowInputs } = setup([".git", "node_modules"])
      edit(rowInputs()[1], ".cache")

      expect(stored()).toEqual([".git", ".cache"])
      expect(values(rowInputs())).toEqual([".git", ".cache"])
    })

    it("emptying the first of two keeps the second visible", () => {
      const { rowInputs } = setup([".git", "node_modules"])
      edit(rowInputs()[0], "")

      expect(stored()).toEqual(["node_modules"])
      expect(values(rowInputs())).toEqual(["node_modules"])
    })

    it("emptying a middle entry keeps the others in order", () => {
      const { rowInputs } = setup([".git", "node_modules", ".cache"])
      edit(rowInputs()[1], "")

      expect(stored()).toEqual([".git", ".cache"])
      expect(values(rowInputs())).toEqual([".git", ".cache"])
    })

    it("emptying the only entry stores the empty default", () => {
      const { rows, rowInputs } = setup([".git"])
      edit(rowInputs()[0], "")

      expect(stored()).toEqual([""])
      expect(rows()).toHaveLength(0)
    })

    it("can add again after emptying an entry", () => {
      const { rowInputs, addInput } = setup([".git", "node_modules"])
      edit(rowInputs()[0], "")
      add(addInput(), ".cache")

      expect(stored()).toEqual(["node_modules", ".cache"])
      expect(values(rowInputs())).toEqual(["node_modules", ".cache"])
    })
  })

  describe("reset button", () => {
    it("restores the default and clears the rows", () => {
      const { rows, reset } = setup([".git", "node_modules"])
      fireEvent.click(reset())

      expect(stored()).toEqual([""])
      expect(rows()).toHaveLength(0)
    })

    it("adding after a reset stores only the new entry", () => {
      const { rowInputs, reset, addInput } = setup([".git"])
      fireEvent.click(reset())
      add(addInput(), ".cache")

      expect(stored()).toEqual([".cache"])
      expect(values(rowInputs())).toEqual([".cache"])
    })

    it("looks disabled only when the exclusions are at the default", () => {
      const { reset, trash } = setup([".git"])
      expect(reset().classList.contains("disabled")).toBe(false)

      fireEvent.click(trash(0))
      expect(reset().classList.contains("disabled")).toBe(true)
    })
  })

  describe("deleting", () => {
    it("removes the clicked row and saves", () => {
      const { rowInputs, trash } = setup([".git", "node_modules", ".cache"])
      fireEvent.click(trash(1))

      expect(stored()).toEqual([".git", ".cache"])
      expect(values(rowInputs())).toEqual([".git", ".cache"])
    })

    it("removes the first row and keeps the rest visible", () => {
      const { rowInputs, trash } = setup([".git", "node_modules"])
      fireEvent.click(trash(0))

      expect(stored()).toEqual(["node_modules"])
      expect(values(rowInputs())).toEqual(["node_modules"])
    })

    it("removing the last remaining row stores the empty default", () => {
      const { rows, trash } = setup([".git"])
      fireEvent.click(trash(0))

      expect(stored()).toEqual([""])
      expect(rows()).toHaveLength(0)
    })

    it("can add after deleting", () => {
      const { rowInputs, trash, addInput } = setup([".git", "node_modules"])
      fireEvent.click(trash(0))
      add(addInput(), ".cache")

      expect(stored()).toEqual(["node_modules", ".cache"])
      expect(values(rowInputs())).toEqual(["node_modules", ".cache"])
    })
  })
})
