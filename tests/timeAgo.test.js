import { describe, expect, it } from "vitest"
import { timeAgo } from "../src/renderer/src/utils/timeAgo.js"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe("timeAgo", () => {
  it.each([
    [0, "just now"],
    [MINUTE, "1 minute ago"],
    [2 * HOUR, "2 hours ago"],
    [3 * DAY, "3 days ago"]
  ])("formats a date %ims in the past as %s", (ms, expected) => {
    expect(timeAgo.format(Date.now() - ms)).toBe(expected)
  })

  it("accepts Date objects", () => {
    expect(timeAgo.format(new Date(Date.now() - 5 * MINUTE))).toBe("5 minutes ago")
  })

  it("formats future dates", () => {
    expect(timeAgo.format(Date.now() + HOUR)).toBe("in 1 hour")
  })
})
