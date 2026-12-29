import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const loadModule = (file: string) =>
  import(pathToFileURL(resolve("public/assembly-viewer/a3", file)).href);

test("A3 assembly contains independent, bilingual, internally referenced meshes", () => {
  const packed = readFileSync("assets/assembly/a3-8p.glb.gz");
  assert.ok(packed.length < 4_500_000);
  const bytes = gunzipSync(packed);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const model = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  assert.equal(model.nodes.length, 211);
  assert.equal(model.buffers.length, 1);
  assert.equal(model.buffers[0].uri, undefined);
  assert.equal(model.images?.length ?? 0, 0);
  const ids = new Set<string>();
  for (const node of model.nodes) {
    const { id, cat, name, sq } = node.extras;
    assert.ok(
      id && cat && name && sq && model.meshes[node.mesh].primitives.length,
    );
    assert.ok(!/[<>]/.test(name + sq));
    ids.add(id);
  }
  assert.equal(ids.size, 211);
  for (const id of [
    "hood",
    "hatch",
    "doorL",
    "doorR",
    "crank",
    "piston0",
    "piston3",
    "rotorLF",
    "rotorRB",
  ]) {
    assert.ok(ids.has(id), id);
  }
});

test("stock search compares words and article numbers without modifying quantities", async () => {
  const { lookup, termFor } = await loadModule("stock.mjs");
  const parts = Object.freeze([
    Object.freeze({ sku: "BR-98", name: "Bremsscheibe vorne", quantity: 2 }),
    Object.freeze({ sku: "OF-2", name: "Ölfilter", quantity: 0 }),
  ]);
  assert.equal(termFor("Bremsscheibe vorn links"), "Bremsscheibe");
  assert.equal(termFor("Zündkerze 4"), "Zündkerze");
  assert.deepEqual(lookup(parts, "bremsscheibe"), [parts[0]]);
  assert.deepEqual(lookup(parts, "BR-98"), [parts[0]]);
  assert.deepEqual(lookup(parts, "olfilter"), [parts[1]]);
  assert.deepEqual(lookup(parts, "Radlager"), []);
  assert.deepEqual(lookup(parts, ""), []);
});
