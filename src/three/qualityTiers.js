/**
 * Quality tiers for Laptop vs Phone, plus portrait detection.
 * On phones, outer petals & stem density are reduced while keeping the seed disk intact.
 */
export const TIERS = {
  laptop: {
    name: 'laptop',
    seedCount: 650,
    petalRings: 2,
    petalsPerRing: [26, 30],
    wordsPerPetal: 6,
    stemWords: 110,
    leafWords: 72,
    pixelRatioCap: 2.0,
    bloomScale: 0.5,
    bloomMips: 5,
    stars: 3500,
    fireflies: 140,
    targetFps: 60,
    useFakeGlow: false,
  },
  phone: {
    name: 'phone',
    seedCount: 520,
    petalRings: 2,
    petalsPerRing: [22, 24],
    wordsPerPetal: 5,
    stemWords: 70,
    leafWords: 48,
    pixelRatioCap: 1.5,
    bloomScale: 0.25,
    bloomMips: 3,
    stars: 1400,
    fireflies: 60,
    targetFps: 60,
    useFakeGlow: false,
  },
  phoneLow: {
    name: 'phoneLow',
    seedCount: 420,
    petalRings: 2,
    petalsPerRing: [18, 20],
    wordsPerPetal: 4,
    stemWords: 50,
    leafWords: 32,
    pixelRatioCap: 1.0,
    bloomScale: 0.25,
    bloomMips: 2,
    stars: 800,
    fireflies: 40,
    targetFps: 30,
    useFakeGlow: true,
  },
};

export function detectInitialTier() {
  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 820;
  const lowCores = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;

  if (isTouch || smallScreen || lowCores) {
    return TIERS.phone;
  }
  return TIERS.laptop;
}

export function isPortraitViewport() {
  return window.innerHeight > window.innerWidth;
}
