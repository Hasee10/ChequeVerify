/**
 * Pixel-only checks on what will be sent to the frozen model. No recognition, no field labels.
 * Evidence: RECOGNITION_RELIABILITY_AUDIT.md §7.1 and §5 (preprocessing).
 */

/** Smallest box or crop side accepted by the backend, in source pixels (backend/app.py MIN_SIDE). */
export const MIN_SIDE_PX = 8;
/** Height/width limits asserted by the upstream LoGo-HTR transform (ScaleToLimitRange: 16/1024 and 256/16 + 1).
 * Outside this range the backend fails with HTTP 500 instead of a clear message. */
export const MIN_RATIO = 16 / 1024;
export const MAX_RATIO = 256 / 16 + 1;

/** Whole-cheque check: an image this wide for its height, or this short, is a single field rather than a cheque.
 * Measured: 182 of 205 non-cheque images caught, 0 of 1,376 cheques flagged (synthetic and specimen cheques only). */
export const SINGLE_FIELD_ASPECT = 3.0;
export const SINGLE_FIELD_MAX_HEIGHT = 120;

export type ChequeCheck =
  | { kind: "cheque" }
  | { kind: "single_field"; reason: "wide" | "short"; aspect: number; width: number; height: number };

/** width and height after EXIF orientation. */
export function classifyChequeImage(width: number, height: number): ChequeCheck {
  const aspect = width / Math.max(1, height);
  if (aspect >= SINGLE_FIELD_ASPECT) return { kind: "single_field", reason: "wide", aspect, width, height };
  if (height < SINGLE_FIELD_MAX_HEIGHT) return { kind: "single_field", reason: "short", aspect, width, height };
  return { kind: "cheque" };
}

/** Why a crop of this size cannot be sent, or null. `what` names it in the message ("figures box", "words crop"). */
export function cropShapeProblem(width: number, height: number, what: string): string | null {
  if (width < MIN_SIDE_PX || height < MIN_SIDE_PX)
    return `The ${what} is too small (${width} × ${height} px). It needs at least ${MIN_SIDE_PX} px on each side.`;
  const r = height / width;
  if (r < MIN_RATIO)
    return `The ${what} is too thin (${width} × ${height} px). The model accepts at most 64 times wider than tall; make it taller or split it.`;
  if (r > MAX_RATIO)
    return `The ${what} is too narrow (${width} × ${height} px). The model accepts at most 17 times taller than wide; make it wider.`;
  return null;
}

/** Decoded size of an image file after EXIF orientation (browser only). */
export async function imageSize(file: Blob): Promise<{ w: number; h: number }> {
  const b = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = { w: b.width, h: b.height };
  b.close();
  return size;
}
