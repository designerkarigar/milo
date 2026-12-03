// Client-side image helpers for uploads that go to the API as base64 (the backend stores them in Firebase Storage).
// Downscaling first keeps the JSON body well under the API Gateway / Lambda payload limits.

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file couldn't be read as an image."));
    };
    img.src = url;
  });

/** Returns a reason the file can't be used, or null. */
export const imageFileProblem = (file) => {
  if (!file) return "Choose an image.";
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) return "Use a JPG, PNG or WebP image.";
  if (file.size > MAX_IMAGE_INPUT_BYTES) return "That image is larger than 10 MB.";
  return null;
};

/**
 * Downscales an image so its longer side is at most `maxSide` px and re-encodes it as JPEG.
 * Resolves to { base64, contentType } with raw base64 (no data: prefix).
 */
export const imageFileToJpegBase64 = async (file, { maxSide = 800, quality = 0.85 } = {}) => {
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNG areas would otherwise turn black in JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), contentType: "image/jpeg" };
};
