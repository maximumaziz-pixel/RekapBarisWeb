const MAX_IMAGE_WIDTH = 1200;
const JPEG_QUALITY = 0.8;

export async function compressImageFile(file, {
  maxWidth = MAX_IMAGE_WIDTH,
  quality = JPEG_QUALITY
} = {}) {
  if (!(file instanceof File)) {
    throw new TypeError("Berkas yang dipilih bukan gambar.");
  }

  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  let detectedMime = "";
  if (signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff) detectedMime = "image/jpeg";
  else if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => signature[index] === byte)) detectedMime = "image/png";
  else if (String.fromCharCode(...signature.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...signature.slice(8, 12)) === "WEBP") detectedMime = "image/webp";
  const declaredMime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!detectedMime || (declaredMime && declaredMime !== "application/octet-stream" && declaredMime !== detectedMime)) {
    throw new Error("Format gambar tidak didukung. Gunakan JPEG, PNG, atau WebP.");
  }

  let image;
  try {
    image = await createImageBitmap(new Blob([file], { type: detectedMime }));
  } catch {
    throw new Error("Foto tidak dapat dibaca. Pilih ulang file JPEG, PNG, atau WebP yang valid.");
  }
  try {
    const scale = Math.min(1, maxWidth / image.width);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Browser tidak dapat memproses gambar.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("Gambar tidak dapat dikompresi."));
      }, "image/jpeg", quality);
    });
    const filename = `${file.name.replace(/\.[^.]+$/, "") || "image"}.jpg`;
    return new File([blob], filename, { type: "image/jpeg", lastModified: Date.now() });
  } finally {
    image.close();
  }
}
