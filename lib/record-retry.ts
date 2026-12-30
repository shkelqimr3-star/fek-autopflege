import {createHmac} from "node:crypto";

export function validRetryKey(key:string) {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key);
}

// Bind retries to one user's exact submission. The existing primary key makes
// simultaneous creates atomic, including when a serverless instance is restarted.
export function recordRetryId(userId: string, kind: string, key: string, values: Record<string,string>) {
  if (!validRetryKey(key)) throw Error("Invalid request key");
  const secret = process.env.FEK_AUTH_SECRET;
  if (!secret || secret.length < 32) throw Error("Missing session configuration");
  const input = JSON.stringify(["workshop-record-v1", userId, kind, key,
    Object.keys(values).sort().map(field => [field, values[field]])]);
  return "r" + createHmac("sha256", secret).update(input).digest("hex").slice(0, 32);
}
