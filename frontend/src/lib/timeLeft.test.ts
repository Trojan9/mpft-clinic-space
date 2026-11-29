import { describe, expect, it } from "vitest";
import { announcedTimeLeft, formatTimeLeft } from "./timeLeft";

describe("formatTimeLeft", () => {
  it.each([
    [120, "2 minutes"],
    [105, "1 minute 45 seconds"],
    [61, "1 minute 1 second"],
    [60, "1 minute"],
    [45, "45 seconds"],
    [1, "1 second"],
    [0, "0 seconds"],
    [-5, "0 seconds"],
    [44.2, "45 seconds"],
  ])("%s seconds reads as %s", (seconds, expected) => {
    expect(formatTimeLeft(seconds)).toBe(expected);
  });
});

describe("announcedTimeLeft", () => {
  it("only changes every 30 seconds, so screen readers are not interrupted every second", () => {
    expect(announcedTimeLeft(120)).toBe("2 minutes");
    expect(announcedTimeLeft(119)).toBe("2 minutes");
    expect(announcedTimeLeft(91)).toBe("2 minutes");
    expect(announcedTimeLeft(90)).toBe("1 minute 30 seconds");
    expect(announcedTimeLeft(31)).toBe("1 minute");
    expect(announcedTimeLeft(30)).toBe("30 seconds");
    expect(announcedTimeLeft(1)).toBe("30 seconds");
  });
});
