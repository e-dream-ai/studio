export const IMAGE_COUNT_OPTIONS = [1, 4, 8, 12, 16, 24] as const;

export const parseSize = (
  size: string,
): { width: number; height: number } | null => {
  const match = size.match(/^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/i);
  if (!match) {
    return null;
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
};

export const formatSizeLabel = (size: string): string => size.replace("*", "x");

type Ratio = readonly [number, number];

const COMMON_RATIOS: readonly [Ratio, ...Ratio[]] = [
  [1, 1],
  [4, 3],
  [3, 4],
  [3, 2],
  [2, 3],
  [5, 4],
  [4, 5],
  [16, 9],
  [9, 16],
  [21, 9],
  [9, 21],
];

const RATIO_TOLERANCE = 0.02;

const ratioDrift = (width: number, height: number, [w, h]: Ratio): number =>
  Math.abs((width * h) / (height * w) - 1);

export const aspectRatioLabel = (size: string): string | null => {
  const parsed = parseSize(size);
  if (!parsed) {
    return null;
  }
  const { width, height } = parsed;
  const nearest = COMMON_RATIOS.reduce((best, ratio) =>
    ratioDrift(width, height, ratio) < ratioDrift(width, height, best)
      ? ratio
      : best,
  );
  const drift = ratioDrift(width, height, nearest);
  if (drift > RATIO_TOLERANCE) {
    return null;
  }
  const label = `${nearest[0]}:${nearest[1]}`;
  return drift === 0 ? label : `≈${label}`;
};

export const clampSizeToAllowed = (
  currentSize: string,
  sizes: readonly string[],
): string => {
  const [first] = sizes;
  if (first === undefined) {
    return currentSize;
  }
  return sizes.includes(currentSize) ? currentSize : first;
};
