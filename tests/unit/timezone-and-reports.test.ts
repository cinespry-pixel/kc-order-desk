import { describe, expect, it } from "vitest";
import {
  getIstBusinessDate,
  isOrderOverdue,
  isWorkingDayIst,
} from "@/lib/timezone";
import {
  buildDailyClosingReportText,
  generateOrdersCsv,
  generateOrdersExcelBuffer,
} from "@/lib/operations/reports";
import { computeDashboardMetrics } from "@/lib/operations/metrics";
import { buildUnitTestOrders, readDevState } from "@/lib/dev-fixtures";

describe("Asia/Kolkata timezone and business dates", () => {
  it("converts UTC timestamps across midnight IST accurately", () => {
    // 2026-12-11T18:45:00Z is 2026-12-12 00:15 IST
    expect(getIstBusinessDate("2026-12-11T18:45:00Z")).toBe("2026-12-12");
    // 2026-12-11T18:20:00Z is 2026-12-11 23:50 IST
    expect(getIstBusinessDate("2026-12-11T18:20:00Z")).toBe("2026-12-11");
  });

  it("respects configured working days and holidays in IST", () => {
    const holidayUtc = new Date("2026-08-15T06:00:00Z"); // 11:30 IST Saturday
    expect(isWorkingDayIst(holidayUtc, [1, 2, 3, 4, 5, 6], ["2026-08-15"])).toBe(false);
    const workUtc = new Date("2026-08-14T06:00:00Z"); // Friday
    expect(isWorkingDayIst(workUtc, [1, 2, 3, 4, 5, 6], ["2026-08-15"])).toBe(true);
  });

  it("excludes cancelled and completed orders from overdue check", () => {
    const past = "2026-12-01T00:00:00Z";
    const now = new Date("2026-12-12T10:00:00Z");
    expect(isOrderOverdue(past, "processing", false, "unfulfilled", now)).toBe(true);
    expect(isOrderOverdue(past, "completed", false, "unfulfilled", now)).toBe(false);
    expect(isOrderOverdue(past, "processing", true, "unfulfilled", now)).toBe(false);
    expect(isOrderOverdue(past, "processing", false, "fulfilled", now)).toBe(false);
  });
});

describe("Dynamic reports and CSV/Excel exports", () => {
  it("generates dynamic closing report text, CSV, and valid XLSX workbook", async () => {
    const state = readDevState();
    const testOrders = buildUnitTestOrders(state.staffMembers);
    const metrics = computeDashboardMetrics({
      orders: testOrders,
      staff: state.staffMembers,
      pendingReasons: state.pendingReasons,
      auditLogs: state.auditLogs,
      shopifyStore: state.shopifyStore,
      queue: state.queue,
      whatsappDryRun: true,
      whatsappConfigured: true,
    });

    const text = buildDailyClosingReportText(metrics);
    expect(text).toContain("KC ORDER DESK — DAILY CLOSING REPORT");
    expect(text).toContain("Staff Performance:");
    expect(text).toContain("Pending Reasons:");

    const csv = generateOrdersCsv(testOrders, state.pendingReasons);
    expect(csv).toContain("Order Number");
    expect(csv).toContain("#KC-4081");

    const xlsx = await generateOrdersExcelBuffer(
      testOrders,
      metrics,
      state.pendingReasons
    );
    expect(xlsx.byteLength).toBeGreaterThan(2000);
    // XLSX files start with PK zip signature
    expect(xlsx.subarray(0, 2).toString("utf8")).toBe("PK");
  });
});
