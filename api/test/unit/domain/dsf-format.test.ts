import { exportBaseName, formatAmount, formatDate, formatMonth } from "../../../src/domain/dsf/dsf-format";
import { aStatement } from "../../support/statement";

describe("DSF formatting", () => {
  it("groups thousands with a plain space and keeps the sign", () => {
    expect(formatAmount(0)).toBe("0");
    expect(formatAmount(999)).toBe("999");
    expect(formatAmount(1000)).toBe("1 000");
    expect(formatAmount(1_234_567)).toBe("1 234 567");
    expect(formatAmount(-45_000)).toBe("-45 000");
  });

  it("formats dates and months in French", () => {
    expect(formatDate("2026-03-05")).toBe("05/03/2026");
    expect(formatMonth("2026-08")).toBe("août 2026");
    expect(formatMonth("2027-12")).toBe("décembre 2027");
  });

  it("names the files after the fiscal year", () => {
    expect(exportBaseName(aStatement())).toBe("DSF-2026-01-01-2026-12-31");
  });
});
