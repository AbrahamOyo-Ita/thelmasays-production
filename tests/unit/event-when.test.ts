import { describe, expect, it } from "vitest";
import { eventWhen, startTimeAnnounced } from "@/lib/time";

describe("eventWhen (D-065)", () => {
  it("shows the date alone while the start time is not announced (00:00 Lagos)", () => {
    const start = new Date("2027-01-09T00:00:00+01:00");
    expect(startTimeAnnounced(start)).toBe(false);
    expect(eventWhen(start, new Date("2027-01-09T23:59:00+01:00"))).toBe("9 Jan 2027, time to be announced");
  });
  it("shows start and end once a time is set", () => {
    const start = new Date("2027-01-09T10:00:00+01:00");
    expect(startTimeAnnounced(start)).toBe(true);
    expect(eventWhen(start, new Date("2027-01-09T16:00:00+01:00"))).toBe("9 Jan 2027, 10:00 AM to 4:00 PM");
    expect(eventWhen(start)).toBe("9 Jan 2027, 10:00 AM");
  });
  it("uses Lagos time, not the server's", () => {
    // 23:00 UTC on the 8th is midnight on the 9th in Lagos.
    expect(startTimeAnnounced(new Date("2027-01-08T23:00:00Z"))).toBe(false);
  });
  it("spans days by date", () => {
    expect(eventWhen(new Date("2027-01-09T09:00:00+01:00"), new Date("2027-01-10T17:00:00+01:00"))).toBe("9 Jan 2027 to 10 Jan 2027");
  });
});
