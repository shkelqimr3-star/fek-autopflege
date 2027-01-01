import test from "node:test";
import assert from "node:assert/strict";
import { germanCount } from "../lib/german-count";

test("German item counts use singular only for one item", () => {
  assert.equal(germanCount(0, "Termin", "Termine"), "0 Termine");
  assert.equal(germanCount(1, "Kunde", "Kunden"), "1 Kunde");
  assert.equal(germanCount(2, "Auftrag", "Aufträge"), "2 Aufträge");
  assert.equal(germanCount(11, "offene Anfrage", "offene Anfragen"), "11 offene Anfragen");
});
