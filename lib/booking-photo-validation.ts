import { imageData, RequestError } from "./request-security";
import { MAX_BOOKING_PHOTOS, MAX_BOOKING_PHOTO_BYTES, MAX_BOOKING_PHOTO_DIMENSION } from "./booking-photos";

const prefix = "data:image/jpeg;base64,";
const bad = () => new RequestError("Ungültiges Foto. Bitte ein JPEG-Fahrzeugfoto auswählen.");

// Accept only bounded JPEGs. Strip application/comment segments (EXIF, GPS,
// ICC and other metadata); verify framing, dimensions, scans and exact EOI.
// Never serve submitted content as HTML or allow SVG, remote URLs or documents.
export function cleanBookingPhoto(value: unknown): string {
  const validated = imageData(value, MAX_BOOKING_PHOTO_BYTES);
  if (!validated.startsWith(prefix)) throw bad();
  const encoded = validated.slice(prefix.length), buf = Buffer.from(encoded, "base64");
  if (buf.toString("base64") !== encoded || buf.length < 20) throw bad();
  const segments: Buffer[] = [buf.subarray(0, 2)];
  let pos = 2, frame = false, scan = false;
  while (pos < buf.length) {
    const start = pos;
    if (buf[pos++] !== 0xff) throw bad();
    while (buf[pos] === 0xff) pos++;
    const marker = buf[pos++];
    if (marker === 0xd9) {
      if (!frame || !scan || pos !== buf.length) throw bad();
      segments.push(Buffer.from([0xff, 0xd9]));
      return prefix + Buffer.concat(segments).toString("base64");
    }
    if (pos + 2 > buf.length) throw bad();
    const length = buf.readUInt16BE(pos), end = pos + length;
    if (length < 2 || end > buf.length) throw bad();
    const app = marker >= 0xe0 && marker <= 0xef || marker === 0xfe;
    if (marker === 0xc0 || marker === 0xc2) {
      if (frame || length < 11 || buf[pos + 2] !== 8) throw bad();
      const height = buf.readUInt16BE(pos + 3), width = buf.readUInt16BE(pos + 5), components = buf[pos + 7];
      if (!height || !width || height > MAX_BOOKING_PHOTO_DIMENSION || width > MAX_BOOKING_PHOTO_DIMENSION || ![1,3].includes(components) || length !== 8 + 3 * components) throw bad();
      frame = true;
    } else if (!app && ![0xc4,0xdb,0xdd,0xda].includes(marker)) throw bad();
    if (!app) segments.push(buf.subarray(start, end));
    pos = end;
    if (marker === 0xda) {
      if (!frame || length < 6) throw bad();
      scan = true;
      const scanStart = pos;
      // Entropy content: FF00 is escaped data; FFD0..D7 are restart markers.
      while (pos < buf.length) {
        if (buf[pos] !== 0xff) { pos++; continue; }
        let next = pos + 1;
        while (buf[next] === 0xff) next++;
        if (next >= buf.length) throw bad();
        const code = buf[next];
        if (code === 0 || (code >= 0xd0 && code <= 0xd7)) { pos = next + 1; continue; }
        break;
      }
      if (pos === scanStart || pos === buf.length) throw bad();
      segments.push(buf.subarray(scanStart, pos));
    }
  }
  throw bad();
}
export function bookingPhotos(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_BOOKING_PHOTOS) throw new RequestError("Maximal drei Fahrzeugfotos erlaubt.");
  return value.map(cleanBookingPhoto);
}
export function storedBookingPhotos(value: string | null): string[] {
  try { return value ? bookingPhotos(JSON.parse(value)) : []; } catch { return []; }
}
