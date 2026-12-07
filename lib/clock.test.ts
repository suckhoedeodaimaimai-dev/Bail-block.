import { describe, expect, it } from "vitest";
import { greetingForHour, isHourWithinWindow, nextEligibleHour, nextHour, spokenAnnouncement, spokenHour, spokenVietnameseHour, strikesForHour, toTwelveHour } from "./clock";

describe("12-hour bell logic", () => {
  it("rings the exact 12-hour number for all 24-hour values", () => {
    for (let hour = 0; hour < 24; hour += 1) {
      expect(strikesForHour(hour)).toBe(hour % 12 || 12);
    }
  });

  it("maps midnight and noon to twelve", () => {
    expect(toTwelveHour(0)).toBe(12);
    expect(toTwelveHour(12)).toBe(12);
    expect(toTwelveHour(17)).toBe(5);
  });

  it("reads the hour in English after the chimes", () => {
    expect(spokenHour(5)).toBe("It is five o'clock A.M.");
    expect(spokenHour(17)).toBe("It is five o'clock P.M.");
    expect(spokenHour(0)).toBe("It is twelve o'clock A.M.");
    expect(spokenHour(12)).toBe("It is twelve o'clock P.M.");
  });

  it("uses the requested greetings, with Good night at midnight only", () => {
    expect(greetingForHour(6)).toBe("Good morning");
    expect(greetingForHour(13)).toBe("Good afternoon");
    expect(greetingForHour(0)).toBe("Good night");
    expect(greetingForHour(12)).toBeNull();
    expect(spokenAnnouncement(6)).toBe("Good morning. It is six o'clock A.M.");
    expect(spokenAnnouncement(13)).toBe("Good afternoon. It is one o'clock P.M.");
    expect(spokenAnnouncement(0)).toBe("Good night. It is twelve o'clock A.M.");
  });

  it("speaks Vietnamese morning, noon, afternoon, evening, and night clearly", () => {
    expect(spokenVietnameseHour(11)).toBe("buổi sáng. Bây giờ là mười một giờ.");
    expect(spokenVietnameseHour(6)).toBe("Chào buổi sáng. Bây giờ là sáu giờ.");
    expect(spokenVietnameseHour(12)).toBe("Chào buổi trưa. Bây giờ là mười hai giờ.");
    expect(spokenVietnameseHour(13)).toBe("Chào buổi chiều. Bây giờ là một giờ.");
    expect(spokenVietnameseHour(17)).toBe("buổi chiều. Bây giờ là năm giờ.");
    expect(spokenVietnameseHour(18)).toBe("buổi tối. Bây giờ là sáu giờ.");
    expect(spokenVietnameseHour(22)).toBe("buổi đêm. Bây giờ là mười giờ.");
    expect(spokenVietnameseHour(23)).toBe("buổi đêm. Bây giờ là mười một giờ.");
    expect(spokenVietnameseHour(0)).toBe("Chúc ngủ ngon. Bây giờ là mười hai giờ đêm.");
  });

  it("calculates the next local hour from a Date rather than a running clock", () => {
    expect(nextHour(new Date(2026, 0, 1, 17, 2, 9)).getHours()).toBe(18);
    expect(nextHour(new Date(2026, 0, 1, 17, 59, 59)).getMinutes()).toBe(0);
  });

  it("includes both ends of a daytime alarm window", () => {
    expect(isHourWithinWindow(7, 7, 18)).toBe(true);
    expect(isHourWithinWindow(18, 7, 18)).toBe(true);
    expect(isHourWithinWindow(19, 7, 18)).toBe(false);
  });

  it("supports a window that crosses midnight", () => {
    expect(isHourWithinWindow(22, 22, 6)).toBe(true);
    expect(isHourWithinWindow(23, 22, 6)).toBe(true);
    expect(isHourWithinWindow(0, 22, 6)).toBe(true);
    expect(isHourWithinWindow(6, 22, 6)).toBe(true);
    expect(isHourWithinWindow(7, 22, 6)).toBe(false);
  });

  it("treats equal endpoints as one eligible hour", () => {
    expect(isHourWithinWindow(9, 9, 9)).toBe(true);
    expect(isHourWithinWindow(10, 9, 9)).toBe(false);
  });

  it("skips inactive hours to the next local eligible time", () => {
    const next = nextEligibleHour(new Date(2026, 0, 1, 18, 20), 7, 18);
    expect(next.getDate()).toBe(2);
    expect(next.getHours()).toBe(7);
    expect(next.getMinutes()).toBe(0);
  });
});
