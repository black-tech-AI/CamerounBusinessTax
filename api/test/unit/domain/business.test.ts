import {
  businessNameKey,
  createBusiness,
  normalizeTaxpayerNumber,
  updateBusiness,
} from "../../../src/domain/business/business";
import {
  applyCheckResult,
  assertAcceptsOperations,
  assertNoOverlap,
  canGenerateDsf,
  closeFiscalYear,
  defaultStartDate,
  markExported,
  markGenerated,
  onOperationChanged,
  openFiscalYear,
  reopenFiscalYear,
} from "../../../src/domain/business/fiscal-year";
import { expectDomainError } from "../../support/assertions";
import { aBusiness, aFiscalYear, BUSINESS_ID, NOW, OWNER_ID } from "../../support/factories";

describe("business", () => {
  const input = { name: "  Boutique Ngozi ", activityType: "Commerce" };

  it("creates a business with trimmed fields and optional tax data left empty", () => {
    const business = createBusiness({ id: "b1", ownerId: OWNER_ID, input, now: NOW });
    expect(business).toMatchObject({
      id: "b1",
      ownerId: OWNER_ID,
      name: "Boutique Ngozi",
      taxpayerNumber: null,
      regime: null,
      createdAt: NOW,
      modifiedAt: NOW,
    });
  });

  it("requires a name and an activity type", () => {
    expectDomainError(
      () => createBusiness({ id: "b", ownerId: OWNER_ID, input: { ...input, name: " " }, now: NOW }),
      "REQUIRED_FIELD",
    );
    expectDomainError(
      () => createBusiness({ id: "b", ownerId: OWNER_ID, input: { ...input, activityType: "" }, now: NOW }),
      "REQUIRED_FIELD",
    );
  });

  it("normalizes the taxpayer number", () => {
    expect(normalizeTaxpayerNumber(" m0123 4567 8901a ")).toBe("M012345678901A");
    expectDomainError(() => normalizeTaxpayerNumber("12"), "INVALID_TAXPAYER_NUMBER");
    expectDomainError(() => normalizeTaxpayerNumber("AB-123456789"), "INVALID_TAXPAYER_NUMBER");
  });

  it("accepts a known regime only", () => {
    const business = createBusiness({ id: "b", ownerId: OWNER_ID, input: { ...input, regime: "REAL" }, now: NOW });
    expect(business.regime).toBe("REAL");
    expectDomainError(
      () => createBusiness({ id: "b", ownerId: OWNER_ID, input: { ...input, regime: "OTHER" }, now: NOW }),
      "INVALID_REGIME",
    );
  });

  it("compares names without case, accents or extra spaces", () => {
    expect(businessNameKey("Épicerie  Du Coin")).toBe(businessNameKey("epicerie du coin"));
  });

  it("updates only the fields provided and allows clearing optional ones", () => {
    const business = aBusiness();
    const renamed = updateBusiness(business, { name: "Nouveau nom" }, NOW + 1);
    expect(renamed.name).toBe("Nouveau nom");
    expect(renamed.taxpayerNumber).toBe(business.taxpayerNumber);
    expect(renamed.modifiedAt).toBe(NOW + 1);

    const cleared = updateBusiness(business, { taxpayerNumber: null, regime: null }, NOW + 2);
    expect(cleared.taxpayerNumber).toBeNull();
    expect(cleared.regime).toBeNull();
    expect(business.regime).toBe("SIMPLIFIED");
  });
});

describe("fiscal year", () => {
  it("opens for twelve months starting on the chosen date", () => {
    const year = openFiscalYear({ id: "fy", businessId: BUSINESS_ID, startDate: "2026-07-01", now: NOW });
    expect(year).toMatchObject({ startDate: "2026-07-01", endDate: "2027-06-30", status: "OPEN", closedAt: null });
    expect(defaultStartDate(2026)).toBe("2026-01-01");
    expectDomainError(
      () => openFiscalYear({ id: "fy", businessId: BUSINESS_ID, startDate: "2026-02-30", now: NOW }),
      "INVALID_DATE",
    );
  });

  it("refuses overlapping years but accepts consecutive ones", () => {
    const existing = [aFiscalYear({ id: "a" })];
    const overlapping = openFiscalYear({ id: "b", businessId: BUSINESS_ID, startDate: "2026-06-01", now: NOW });
    expectDomainError(() => assertNoOverlap(overlapping, existing), "FISCAL_YEAR_OVERLAP");

    const next = openFiscalYear({ id: "c", businessId: BUSINESS_ID, startDate: "2027-01-01", now: NOW });
    expect(() => assertNoOverlap(next, existing)).not.toThrow();
  });

  it("does not compare a year with itself", () => {
    const year = aFiscalYear();
    expect(() => assertNoOverlap(year, [year])).not.toThrow();
  });

  describe("lifecycle", () => {
    it("goes back to preparation when an operation changes", () => {
      expect(onOperationChanged(aFiscalYear({ status: "OPEN" }), NOW + 1).status).toBe("IN_PREPARATION");
      expect(onOperationChanged(aFiscalYear({ status: "READY" }), NOW + 1).status).toBe("IN_PREPARATION");
      expect(onOperationChanged(aFiscalYear({ status: "EXPORTED" }), NOW + 1).status).toBe("IN_PREPARATION");
    });

    it("keeps the same object when already in preparation", () => {
      const year = aFiscalYear({ status: "IN_PREPARATION" });
      expect(onOperationChanged(year, NOW + 1)).toBe(year);
    });

    it("refuses any operation change on a closed year", () => {
      const closed = aFiscalYear({ status: "CLOSED" });
      expectDomainError(() => onOperationChanged(closed, NOW), "FISCAL_YEAR_CLOSED");
      expectDomainError(() => assertAcceptsOperations(closed), "FISCAL_YEAR_CLOSED");
    });

    it("becomes BLOCKED or READY depending on blocking alerts", () => {
      expect(applyCheckResult(aFiscalYear(), 2, NOW).status).toBe("BLOCKED");
      expect(applyCheckResult(aFiscalYear(), 0, NOW).status).toBe("READY");
      expect(applyCheckResult(aFiscalYear({ status: "BLOCKED" }), 0, NOW).status).toBe("READY");
      expect(applyCheckResult(aFiscalYear({ status: "READY" }), 1, NOW).status).toBe("BLOCKED");
    });

    it("refuses to check a year that has no operation yet", () => {
      expectDomainError(() => applyCheckResult(aFiscalYear({ status: "OPEN" }), 0, NOW), "NO_OPERATIONS_TO_CHECK");
    });

    it("leaves a generated or exported year untouched when checks run again", () => {
      const generated = aFiscalYear({ status: "GENERATED" });
      expect(applyCheckResult(generated, 3, NOW)).toBe(generated);
    });

    it("allows generation only from READY", () => {
      expect(canGenerateDsf(aFiscalYear({ status: "READY" }))).toBe(true);
      for (const status of ["OPEN", "IN_PREPARATION", "BLOCKED", "GENERATED", "EXPORTED", "CLOSED"] as const) {
        expect(canGenerateDsf(aFiscalYear({ status }))).toBe(false);
      }
      expectDomainError(() => markGenerated(aFiscalYear({ status: "BLOCKED" }), NOW), "DSF_NOT_READY");
      expect(markGenerated(aFiscalYear({ status: "READY" }), NOW).status).toBe("GENERATED");
    });

    it("exports only a generated DSF, and exporting twice is harmless", () => {
      expectDomainError(() => markExported(aFiscalYear({ status: "READY" }), NOW), "DSF_NOT_GENERATED");
      const exported = markExported(aFiscalYear({ status: "GENERATED" }), NOW);
      expect(exported.status).toBe("EXPORTED");
      expect(markExported(exported, NOW + 1)).toBe(exported);
    });

    it("reopens a generated or exported DSF for correction only", () => {
      expect(reopenFiscalYear(aFiscalYear({ status: "GENERATED" }), NOW).status).toBe("IN_PREPARATION");
      expect(reopenFiscalYear(aFiscalYear({ status: "EXPORTED" }), NOW).status).toBe("IN_PREPARATION");
      expectDomainError(() => reopenFiscalYear(aFiscalYear({ status: "READY" }), NOW), "REOPEN_NOT_ALLOWED");
      expectDomainError(() => reopenFiscalYear(aFiscalYear({ status: "CLOSED" }), NOW), "REOPEN_NOT_ALLOWED");
    });

    it("closes only after export, and records the closing time", () => {
      expectDomainError(
        () => closeFiscalYear(aFiscalYear({ status: "GENERATED" }), NOW),
        "EXPORT_REQUIRED_BEFORE_CLOSING",
      );
      const closed = closeFiscalYear(aFiscalYear({ status: "EXPORTED" }), NOW + 5);
      expect(closed).toMatchObject({ status: "CLOSED", closedAt: NOW + 5 });
    });
  });
});
