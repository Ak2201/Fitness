import { fitWithin } from "@/lib/progress/photos";

/**
 * Re-encodes a photo in the browser before upload: long side at most 1600 px, JPEG. Drawing to a canvas drops all
 * metadata, including the GPS location phones store in photos; EXIF rotation is applied first.
 */
export async function reencodePhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw new Error("encode");
  return { blob, ...size };
}
