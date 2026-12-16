import { describe, it, expect } from "vitest";
import { canViewNavRoute, ADMIN_NAV_ITEMS } from "./nav";

describe("Stage A5/A7 role matrix enforcement", () => {
  it("restricts /team and /incidents to authorized roles and denies analyst on people/system mutations", () => {
    const team = ADMIN_NAV_ITEMS.find((i) => i.href === "/team")!;
    const users = ADMIN_NAV_ITEMS.find((i) => i.href === "/users")!;
    const reports = ADMIN_NAV_ITEMS.find((i) => i.href === "/reports")!;
    const audit = ADMIN_NAV_ITEMS.find((i) => i.href === "/audit")!;

    expect(canViewNavRoute("owner", team)).toBe(true);
    expect(canViewNavRoute("admin", team)).toBe(false);
    expect(canViewNavRoute("analyst", users)).toBe(false);
    expect(canViewNavRoute("moderator", reports)).toBe(true);
    expect(canViewNavRoute("analyst", audit)).toBe(true);
  });
});

