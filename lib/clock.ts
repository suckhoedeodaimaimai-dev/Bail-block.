export type Greeting = "Good morning" | "Good afternoon" | "Good night";

const HOUR_WORDS: Record<number, string> = {
  1: "one",
  2: "two",
  3: "three",
  4: "four",
  5: "five",
  6: "six",
  7: "seven",
  8: "eight",
  9: "nine",
  10: "ten",
  11: "eleven",
  12: "twelve",
};

const VIETNAMESE_HOUR_WORDS: Record<number, string> = {
  1: "một",
  2: "hai",
  3: "ba",
  4: "bốn",
  5: "năm",
  6: "sáu",
  7: "bảy",
  8: "tám",
  9: "chín",
  10: "mười",
  11: "mười một",
  12: "mười hai",
};

export function toTwelveHour(hour24: number): number {
  if (!Number.isInteger(hour24) || hour24 < 0 || hour24 > 23) {
    throw new RangeError("Hour must be an integer from 0 through 23.");
  }
  return hour24 % 12 || 12;
}

export function strikesForHour(hour24: number): number {
  return toTwelveHour(hour24);
}

export function greetingForHour(hour24: number): Greeting | null {
  if (!Number.isInteger(hour24) || hour24 < 0 || hour24 > 23) {
    throw new RangeError("Hour must be an integer from 0 through 23.");
  }
  if (hour24 === 6) return "Good morning";
  if (hour24 === 13) return "Good afternoon";
  if (hour24 === 0) return "Good night";
  return null;
}

export function spokenHour(hour24: number): string {
  const twelveHour = toTwelveHour(hour24);
  const period = hour24 < 12 ? "A.M." : "P.M.";
  return `It is ${HOUR_WORDS[twelveHour]} o'clock ${period}`;
}

export function spokenVietnameseHour(hour24: number): string {
  const twelveHour = toTwelveHour(hour24);
  const time = `${VIETNAMESE_HOUR_WORDS[twelveHour]} giờ`;
  if (hour24 === 0) return `Chúc ngủ ngon. Bây giờ là ${time} đêm.`;

  const part = hour24 < 12
    ? "buổi sáng"
    : hour24 === 12
      ? "buổi trưa"
      : hour24 < 18
        ? "buổi chiều"
        : hour24 < 22
          ? "buổi tối"
          : "buổi đêm";
  const greeting = hour24 === 6
    ? "Chào buổi sáng"
    : hour24 === 12
      ? "Chào buổi trưa"
      : hour24 === 13
        ? "Chào buổi chiều"
        : part;
  return `${greeting}. Bây giờ là ${time}.`;
}

export function spokenAnnouncement(hour24: number): string {
  const greeting = greetingForHour(hour24);
  return greeting ? `${greeting}. ${spokenHour(hour24)}` : spokenHour(hour24);
}

export function displayTime(date: Date): string {
  const hour24 = date.getHours();
  const hour12 = toTwelveHour(hour24);
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hour12}:${minutes} ${hour24 < 12 ? "AM" : "PM"}`;
}

export function nextHour(date: Date): Date {
  const next = new Date(date);
  next.setMinutes(0, 0, 0);
  if (next.getTime() <= date.getTime()) next.setHours(next.getHours() + 1);
  return next;
}

export function isHourWithinWindow(hour: number, startHour: number, endHour: number): boolean {
  for (const value of [hour, startHour, endHour]) {
    if (!Number.isInteger(value) || value < 0 || value > 23) {
      throw new RangeError("Hours must be integers from 0 through 23.");
    }
  }
  return startHour <= endHour
    ? hour >= startHour && hour <= endHour
    : hour >= startHour || hour <= endHour;
}

export function nextEligibleHour(date: Date, startHour: number, endHour: number): Date {
  const candidate = nextHour(date);
  for (let checked = 0; checked < 48; checked += 1) {
    if (isHourWithinWindow(candidate.getHours(), startHour, endHour)) return candidate;
    candidate.setHours(candidate.getHours() + 1, 0, 0, 0);
  }
  throw new RangeError("No eligible hour found in the next two days.");
}
