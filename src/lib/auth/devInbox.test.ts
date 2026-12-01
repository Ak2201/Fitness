import { describe, expect, it } from "vitest";
import { devInboxUrl } from "./devInbox";

describe("devInboxUrl", () => {
  it("points to Mailpit for local Supabase in development", () => {
    expect(devInboxUrl({ NODE_ENV: "development", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toBe("http://127.0.0.1:54324");
  });
  it("is null in production or with a hosted project", () => {
    expect(devInboxUrl({ NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toBeNull();
    expect(devInboxUrl({ NODE_ENV: "development", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" })).toBeNull();
  });
});
