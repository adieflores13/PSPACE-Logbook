// Keep the same coordinates in local records, native previews and PDF exports.
export const SIGNATURE_WIDTH = 320;
export const SIGNATURE_HEIGHT = 140;
export const SIGNATURE_VIEWBOX = `0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`;

export function signaturePoint(x: number, y: number, width: number, height: number) {
  const scale = (v: number, size: number, limit: number) => Math.max(0, Math.min(limit, Math.round(v * limit / size)));
  return `${scale(x, width, SIGNATURE_WIDTH)} ${scale(y, height, SIGNATURE_HEIGHT)}`;
}

/** Only accept the pad's move/line format. Taps and zero-length lines are not ink. */
export function hasSignature(path: string): boolean {
  if (typeof path !== "string" || !path.startsWith("M")) return false;
  let previous = "";
  let visible = false;
  for (const command of path.split(/ (?=[ML])/)) {
    const match = /^([ML])(\d{1,3}) (\d{1,3})$/.exec(command);
    if (!match || Number(match[2]) > SIGNATURE_WIDTH || Number(match[3]) > SIGNATURE_HEIGHT) return false;
    const point = `${Number(match[2])} ${Number(match[3])}`;
    if (match[1] === "L" && point !== previous) visible = true;
    previous = point;
  }
  return visible;
}

export function undoStroke(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf(" M")));
}
