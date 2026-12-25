import request from "supertest";
import { AdminRole } from "../../../src/domain/admin/admin";
import { BusinessRow, PageRequest } from "../../../src/application/ports/admin-directory";
import { MAX_EXPORT_ROWS, csvCell, toCsv } from "../../../src/interface/http/csv";
import { seedAdmin, signInAdmin } from "../../support/admin";
import { createTestApp } from "../../support/app";

const business = (n: number, name = `Boutique ${n}`): BusinessRow => ({
  ownerId: "00000000-0000-4000-8000-000000000001",
  id: `b${n}`,
  name,
  activityType: "Commerce",
  taxpayerNumber: null,
  regime: "SIMPLIFIED",
  ownerPhone: "+237650000001",
  createdAt: 1_700_000_000_000,
  fiscalYearCount: 1,
  operationCount: 2,
});

async function setup(role: AdminRole = "support", rows: BusinessRow[] = [business(1)], total = rows.length) {
  const h = createTestApp();
  const email = `${role}@example.org`;
  seedAdmin(h.adminParts, { role, email });
  // The listing answers from a prepared set, page by page, like the real database.
  h.adminParts.directory.listBusinesses = (_filter: unknown, page: PageRequest) => {
    h.adminParts.directory.calls.push({ method: "listBusinesses", args: [page] });
    const items = Array.from(
      { length: Math.min(page.limit, Math.max(0, Math.min(total, 99_999) - page.offset)) },
      (_, i) => rows[(page.offset + i) % rows.length] ?? business(page.offset + i),
    );
    return Promise.resolve({ items, total, limit: page.limit, offset: page.offset });
  };
  const token = await signInAdmin(h, email);
  const get = (path: string) => request(h.app).get(`/v1/admin${path}`).set("Authorization", `Bearer ${token}`);
  return { ...h, get };
}

describe("CSV helpers", () => {
  it("quotes separators, quotes and line breaks", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell("ligne\nsuivante")).toBe('"ligne\nsuivante"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(0)).toBe("0");
  });

  it("neutralises formulas in free text only", () => {
    for (const evil of ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\tx", "\rx"])
      expect(csvCell(evil, true).replace(/^"/, "")).toMatch(/^'/);
    expect(csvCell("+237650000001")).toBe("+237650000001");
    expect(csvCell("Normal", true)).toBe("Normal");
  });

  it("starts with a byte-order mark and ends lines with CRLF", () => {
    const text = toCsv([{ header: "A", value: (r: { a: number }) => r.a }], [{ a: 1 }, { a: 2 }]);
    expect(text).toBe("\uFEFFA\r\n1\r\n2\r\n");
  });
});

describe("back-office CSV exports", () => {
  it("downloads a file with headers, French-Excel separators and the same filters as the list", async () => {
    const h = await setup("support");
    const res = await h.get("/businesses.csv?regime=SIMPLIFIED");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="entreprises-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-export-truncated"]).toBeUndefined();
    const raw = await h
      .get("/businesses.csv")
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => done(null, Buffer.concat(chunks)));
      });
    expect([...raw.body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // the byte-order mark is really sent
    const lines = res.text.replace("\uFEFF", "").trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "Proprietaire;Identifiant;Nom;Activite;NIU;Regime;Telephone proprietaire;Creation;Exercices;Operations",
    );
    expect(lines[1]).toContain("Boutique 1;Commerce;;SIMPLIFIED;+237650000001;2023-11-14T22:13:20.000Z;1;2");
  });

  it("guards a business named like a formula", async () => {
    const h = await setup("support", [business(1, '=HYPERLINK("http://evil")')]);
    const res = await h.get("/businesses.csv");
    expect(res.text).toContain("\"'=HYPERLINK");
  });

  it("collects every page and cuts at the ceiling, saying so", async () => {
    const small = await setup("support", [business(1)], 250);
    const all = await small.get("/businesses.csv");
    expect(all.text.trimEnd().split("\r\n")).toHaveLength(251);

    const big = await setup("support", [business(1)], MAX_EXPORT_ROWS + 500);
    const cut = await big.get("/businesses.csv");
    expect(cut.headers["x-export-truncated"]).toBe("true");
    expect(cut.text.trimEnd().split("\r\n")).toHaveLength(MAX_EXPORT_ROWS + 1);
  });

  it("works for users, fiscal years and operations", async () => {
    const h = await setup("fiscaliste");
    const users = await h.get("/users.csv");
    expect(users.status).toBe(200);
    expect(users.text).toContain("Identifiant;Telephone;Inscription;Entreprises;Statut");
    expect(users.text).toContain("+237650000001");
    expect(users.text).toContain(";ACTIVE");
    const ops = await h.get("/operations.csv?type=SALE");
    expect(ops.text).toContain("Date;Entreprise;Type;Montant FCFA");
    expect(ops.text).toContain("2026-01-02;Boutique;SALE;10;");
    expect((await h.get("/fiscal-years.csv")).status).toBe(200);
  });

  it("refuses bad filters and an anonymous caller; the list keeps working", async () => {
    const h = await setup("support");
    expect((await h.get("/users.csv?status=NOPE")).status).toBe(400);
    expect((await request(h.app).get("/v1/admin/users.csv")).status).toBe(401);
    expect((await h.get("/users")).status).toBe(200);
  });

  it("traces each export in the audit log with the filters and the row count", async () => {
    const h = await setup("support");
    await h.get("/businesses.csv?regime=REAL");
    await new Promise((resolve) => setImmediate(resolve));
    const line = h.adminParts.audit.entries.find((e) => e.action.includes("businesses.csv"));
    expect(line?.details).toMatchObject({ rows: 1, total: 1, truncated: false });
    expect(JSON.stringify(line)).toContain("REAL");
  });
});
