import { describe, expect, it } from "vitest";
import { REST_ALERT_MESSAGE, REST_ALERT_TAG } from "./messages";

describe("rest alert message", () => {
  it("is fixed text with no workout data, replaces the previous alert and opens the workout", () => {
    expect(REST_ALERT_MESSAGE).toEqual({
      title: "Rest is over",
      body: "Time for your next set.",
      url: "/workout",
      tag: REST_ALERT_TAG,
      renotify: true,
      onlyWhenAway: true,
    });
    expect(JSON.stringify(REST_ALERT_MESSAGE)).not.toMatch(/\d/);
  });
});
