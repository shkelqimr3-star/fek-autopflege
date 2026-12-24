import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const legalError = "Bitte zuerst Steuernummer/USt-IdNr., Firmenname und Anschrift in den Einstellungen eintragen.";
const customer = { id: "customer-test", name: "Test", address: "Teststraße 1", email: "test@example.invalid" };
const validSettings = { id: "settings-test", companyName: "F.E.K Test", address: "Teststraße 2", taxNumber: "TEST-123", invoicePrefix: "RE", nextInvoiceNumber: 1 };
type Settings = Omit<typeof validSettings, "taxNumber" | "address"> & { taxNumber: string | null; address: string | null };
let settings: Settings | null;
let created: Record<string, any>[];
let increments: number;
let transactions: number;
const secret = "invoice-route-test-only-secret".repeat(3);
process.env.FEK_AUTH_SECRET = secret;
const payload = Buffer.from(JSON.stringify({ sid: "a".repeat(43), exp: Date.now() + 60_000 })).toString("base64url");
const token = payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
const tx = {
  customer: { findUnique: async () => customer },
  companySettings: {
    findFirst: async () => settings,
    update: async () => { increments++; return { nextInvoiceNumber: 1 + increments }; }
  },
  invoice: { create: async ({ data }: { data: Record<string, any> }) => { created.push(data); return data; } }
};
const db = {
  customer: tx.customer,
  authSession: { findUnique: async () => ({ expiresAt: new Date(Date.now() + 60_000), user: { id: "admin-test", role: "ADMIN", name: "Test", email: "test@example.invalid" } }) },
  $transaction: async (run: (transaction: typeof tx) => Promise<unknown>, options: { isolationLevel: string }) => {
    transactions++;
    assert.equal(options.isolationLevel, "Serializable");
    return run(tx);
  }
};

// Mock by resolved path so the route's alias and auth.ts's relative import
// refer to the same module. No real PrismaClient or Next cookie store is used.
mock.module(require.resolve("../lib/db"), { namedExports: { getDb: () => db } });
mock.module(require.resolve("next/headers"), { namedExports: { cookies: () => ({ get: (name: string) => name === "fek_session" ? { value: token } : undefined }) } });

async function post(input: Record<string, string | undefined>, company: Settings | null = validSettings, enabled = true) {
  // Test-process variable only; no .env or deployment settings are read/changed.
  if(enabled)process.env.FEK_INVOICING_ENABLED="true";else delete process.env.FEK_INVOICING_ENABLED;
  settings = company;
  created = [];
  increments = transactions = 0;
  const { POST } = await import("../app/api/records/route");
  return POST(new Request("http://localhost/api/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "invoice", values: { type: "Rechnung", customerId: customer.id, serviceDate: "2026-12-24", laborCost: "100", partsCost: "0", ...input } })
  }));
}

test("POST Rechnung rejects missing or blank tax number, address or company name before writing or numbering", async () => {
  for (const company of [null, { ...validSettings, taxNumber: null }, { ...validSettings, taxNumber: "" }, { ...validSettings, taxNumber: "   " }, { ...validSettings, address: null }, { ...validSettings, address: " " }, { ...validSettings, companyName: "" }]) {
    const response = await post({}, company);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: legalError });
    assert.equal(transactions, 1);
    assert.equal(created.length, 0);
    assert.equal(increments, 0);
  }
});

test("POST Angebot can be created without tax number or service date", async () => {
  const response = await post({ type: "Angebot", serviceDate: "" }, { ...validSettings, taxNumber: "" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(transactions, 1);
  assert.equal(created.length, 1);
  assert.equal(created[0].type, "Angebot");
  assert.match(created[0].number, /^ANG-\d{4}-[A-F0-9]{12}$/);
  assert.equal(created[0].snapshot.document.serviceDate, null);
  assert.equal(increments, 0);
});

test("POST Rechnung requires service date before writing or numbering", async () => {
  for (const serviceDate of ["", undefined]) {
    const response = await post({ serviceDate });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Leistungsdatum fehlt." });
    assert.equal(transactions, 1);
    assert.equal(created.length, 0);
    assert.equal(increments, 0);
  }
});

test("POST valid Rechnung creates a snapshot and increments the invoice sequence once", async () => {
  const response = await post({});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(transactions, 1);
  assert.equal(increments, 1);
  assert.equal(created.length, 1);
  assert.match(created[0].number, /^RE-\d{4}-000001$/);
  assert.equal(created[0].snapshot.company.taxNumber, "TEST-123");
  assert.equal(created[0].snapshot.document.serviceDate, "2026-12-24");
});


test("POST Rechnung is disabled by default even with complete legal details; Angebot still works", async () => {
  const blocked = await post({}, validSettings, false);
  assert.equal(blocked.status, 403);
  assert.equal(transactions, 0);
  assert.equal(created.length, 0);
  assert.equal(increments, 0);
  const quote = await post({type:"Angebot",serviceDate:""}, {...validSettings,taxNumber:""}, false);
  assert.equal(quote.status, 200);
  assert.equal(created.length, 1);
  assert.equal(created[0].type, "Angebot");
});
