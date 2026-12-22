import { describe, expect, it } from "vitest";
import { pushDeviceState } from "./device";

const base = { hasPushApis: true, permission: "default" as const, subscribed: false, hint: null };

describe("pushDeviceState", () => {
  it("on when this device has a subscription", () => {
    expect(pushDeviceState({ ...base, permission: "granted", subscribed: true })).toBe("on");
  });
  it("off when it could be turned on", () => {
    expect(pushDeviceState(base)).toBe("off");
    expect(pushDeviceState({ ...base, permission: "granted" })).toBe("off");
  });
  it("blocked when the site's notifications are denied", () => {
    expect(pushDeviceState({ ...base, permission: "denied" })).toBe("denied");
  });
  it("iPhone Safari outside the home-screen app needs installing first", () => {
    expect(pushDeviceState({ ...base, hasPushApis: false, hint: "ios-safari" })).toBe("install");
    expect(pushDeviceState({ ...base, hasPushApis: false, hint: "ios-other" })).toBe("install");
  });
  it("unsupported elsewhere without push", () => {
    expect(pushDeviceState({ ...base, hasPushApis: false })).toBe("unsupported");
  });
});
