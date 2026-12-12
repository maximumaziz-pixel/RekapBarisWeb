const MAX_IMAGE_WIDTH = 1200;
const JPEG_QUALITY = 0.8;

export async function compressImageFile(file, {
  maxWidth = MAX_IMAGE_WIDTH,
  quality = JPEG_QUALITY
} = {}) {
  if (!(file instanceof File) || !file.type.startsWith("image/")) {
    throw new TypeError("Berkas yang dipilih bukan gambar.");
  }

  const image = await createImageBitmap(file);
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
