import { partIdentifiers, type PartCatalogFields } from "./part-catalogue";

/** Match a scanned or manually entered label without guessing or changing the code. */
export function resolveInventoryCode<T extends { sku: string } & PartCatalogFields>(parts: readonly T[], raw: string) {
  const code = raw.trim();
  if (!code || code.length > 128 || Array.from(code).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || /^[a-z][a-z0-9+.-]*:\/\//i.test(code)) {
    return { status: "invalid" as const, code };
  }
  const exact = parts.filter(part => partIdentifiers(part).some(value=>value === code));
  if (exact.length === 1) return { status: "found" as const, code, part: exact[0] };
  if (exact.length > 1) return { status: "ambiguous" as const, code };
  const similar = parts.filter(part => partIdentifiers(part).some(value=>value.toLowerCase() === code.toLowerCase()));
  if (similar.length === 1) return { status: "found" as const, code, part: similar[0] };
  if (similar.length > 1) return { status: "ambiguous" as const, code };
  return { status: "missing" as const, code };
}
