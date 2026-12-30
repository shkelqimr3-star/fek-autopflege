type PhotoLimits = {
  fileBytes: number;
  outputBytes: number;
  sizes: readonly number[];
  quality: readonly number[];
};

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Foto konnte nicht gelesen werden."));
    reader.readAsDataURL(blob);
  });
}

// Encode sequentially, only converting the accepted JPEG to the API's base64 format.
// No original image metadata or object URL leaves the browser.
export async function compressPhoto(file: File, limits: PhotoLimits): Promise<string> {
  if (!file.size || file.size > limits.fileBytes) {
    throw Error(`Bitte ein Bild mit maximal ${limits.fileBytes / 1_000_000} MB auswählen.`);
  }
  const image = new Image();
  const canvas = document.createElement("canvas");
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => { throw Error("Foto konnte nicht geöffnet werden. Bitte JPG oder PNG verwenden."); });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h || w * h > 60_000_000) throw Error("Ungültige Bildgröße.");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Bildverarbeitung nicht verfügbar.");
    let previous = 0;
    for (const max of limits.sizes) {
      const scale = Math.min(1, max / Math.max(w, h));
      if (scale === previous) continue;
      previous = scale;
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const q of limits.quality) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", q));
        if (blob?.type === "image/jpeg" && blob.size > 0 && blob.size <= limits.outputBytes) return dataUrl(blob);
      }
    }
    throw Error("Foto konnte nicht ausreichend komprimiert werden.");
  } finally {
    canvas.width = canvas.height = 1;
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
