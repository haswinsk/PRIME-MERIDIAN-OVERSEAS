export const INTRO_ORDER = ['passport-cover', 'open-passport-airplane', 'airplane-toward-earth', 'cabin-window', 'earth-in-space', 'great-wall-of-china', 'petra', 'colosseum', 'chichen-itza', 'machu-picchu', 'taj-mahal', 'christ-the-redeemer', 'final-global-journey'] as const;

export const WONDERS = [
  { name: 'Great Wall of China', country: 'China', lat: 40.4319, lon: 116.5704 },
  { name: 'Petra', country: 'Jordan', lat: 30.3285, lon: 35.4444 },
  { name: 'Colosseum', country: 'Italy', lat: 41.8902, lon: 12.4922 },
  { name: 'Chich\u00e9n Itz\u00e1', country: 'Mexico', lat: 20.6843, lon: -88.5678 },
  { name: 'Machu Picchu', country: 'Peru', lat: -13.1631, lon: -72.545 },
  { name: 'Taj Mahal', country: 'India', lat: 27.1751, lon: 78.0421 },
  { name: 'Christ the Redeemer', country: 'Brazil', lat: -22.9519, lon: -43.2105 },
] as const;

type Frame = { id: typeof INTRO_ORDER[number]; desktop: string; mobile?: string };
const assetPath = /^\/intro\/[a-z0-9][a-z0-9_-]*\.(?:avif|webp|jpg|jpeg|png)$/i;

export function validateManifest(input: unknown): Frame[] | null {
  if (!input || typeof input !== 'object' || !('frames' in input) || !Array.isArray(input.frames) || input.frames.length !== INTRO_ORDER.length) return null;
  const paths = new Set<string>();
  for (const [index, frame] of input.frames.entries()) {
    if (!frame || frame.id !== INTRO_ORDER[index] || typeof frame.desktop !== 'string' || !assetPath.test(frame.desktop) || paths.has(frame.desktop)) return null;
    paths.add(frame.desktop);
    if (frame.mobile !== undefined) {
      if (typeof frame.mobile !== 'string' || !assetPath.test(frame.mobile) || paths.has(frame.mobile)) return null;
      paths.add(frame.mobile);
    }
  }
  return input.frames as Frame[];
}

export async function getManifest(signal: AbortSignal) {
  try {
    const response = await fetch('/intro/manifest.json', { signal, cache: 'no-cache' });
    if (!response.ok) return null;
    return validateManifest(await response.json());
  } catch { return null; }
}

function preload(path: string, signal: AbortSignal) {
  const image = new Image();
  const stop = () => { image.src = ''; };
  signal.addEventListener('abort', stop, { once: true });
  image.src = path;
  return image.decode().then(() => image).finally(() => signal.removeEventListener('abort', stop));
}

export async function preloadSequence(frames: Frame[], mobile: boolean, signal: AbortSignal) {
  const images = await Promise.all(frames.map(frame => preload(mobile ? frame.mobile ?? frame.desktop : frame.desktop, signal)));
  const earth = await preload(`/geo/earth-day-${mobile ? 1024 : 2048}.webp`, signal);
  return { images, earth };
}

export type SequenceAssets = Awaited<ReturnType<typeof preloadSequence>>;