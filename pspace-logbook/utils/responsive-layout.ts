export function isCompactWidth(width: number, fontScale = 1): boolean {
  return width / Math.max(fontScale, 1) < 360;
}
