// One record for EVERY source pixel: no resampling, interpolation or threshold.
// Display height is relative to the scan's estimated paper tone (90th percentile).
export function reliefPixels(data: ArrayLike<number>, width: number, height: number) {
  if (data.length !== width * height * 4) throw new Error("Invalid source pixel dimensions");
  const luminance = Array.from({ length: width * height }, (_, index) => {
    const i = index * 4, alpha = data[i + 3] / 255;
    return alpha * (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]) / 255 + 1 - alpha;
  });
  const ordered = [...luminance].sort((a, b) => a - b);
  const paper = Math.max(.1, ordered[Math.floor((ordered.length - 1) * .9)]);
  return luminance.map((value, index) => ({
    x: index % width, y: Math.floor(index / width), luminance: value,
    ink: Math.max(0, (paper - value) / paper),
  }));
}
