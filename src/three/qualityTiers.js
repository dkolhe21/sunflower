/**
 * Quality tiers for Laptop vs Phone, plus portrait detection.
 * On phones, outer petals & stem density are reduced while keeping the seed disk intact.
 */
export const TIERS = {
  laptop: {
    name: 'laptop',
    seedCount: 950,
    petalRings: 4,
    petalsPerRing: [36, 44, 52, 60],
    wordsPerPetal: 7,
    stemWords: 180,
    leafWords: 120,
    pixelRatioCap: 2.0,
    bloomScale: 0.5, // 1/2 resolution
    bloomMips: 5,
    stars: 4000,
    fireflies: 200,
    targetFps: 60,
    useFakeGlow: false,
  },
  phone: {
    name: 'phone',
    seedCount: 750, // Seed disk kept dense so it reads clearly as a sunflower
    petalRings: 3,
    petalsPerRing: [24, 28, 32],
    wordsPerPetal: 4,
    stemWords: 80,
    leafWords: 50,
    pixelRatioCap: 1.5,
    bloomScale: 0.25, // 1/4 resolution
    bloomMips: 3,
    stars: 1500,
    fireflies: 60,
    targetFps: 60,
    useFakeGlow: false,
  },
  phoneLow: {
    name: 'phoneLow',
    seedCount: 650,
    petalRings: 2,
    petalsPerRing: [22, 26],
    wordsPerPetal: 3,
    stemWords: 55,
    leafWords: 35,
    pixelRatioCap: 1.0,
    bloomScale: 0.25,
    bloomMips: 2,
    stars: 900,
    fireflies: 40,
    targetFps: 30,
    useFakeGlow: true, // Fake additive glow fallback if phone struggles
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
