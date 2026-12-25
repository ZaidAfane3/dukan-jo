/* How far a button shrinks while pressed and how it comes back (components/PressFeel.tsx). The idea is Arc's button
   (https://uiarc.dev/components/button, MIT, licenses/uiarc-LICENSE.txt): an icon button presses a little deeper and a
   wide one a little less, so every size feels like the same push. */

/** The press in: quick */
export const PRESS_MS = 100;
/** The way back: long enough for the spring to settle */
export const RELEASE_MS = 340;

/** The scale of a pressed button, by its width in pixels */
export const pressDepth = (width: number): number => (width > 220 ? 0.985 : width > 0 && width <= 48 ? 0.96 : 0.97);

/** The way back as keyframes: a spring with no bounce, fast at first and settling softly at full size */
export function releaseFrames(from: number, steps = 14): number[] {
  const speed = 26;
  const frames = Array.from({ length: steps }, (_, i) => {
    const t = (speed * RELEASE_MS * i) / (steps - 1) / 1000;
    return 1 - (1 - from) * (1 + t) * Math.exp(-t);
  });
  frames[steps - 1] = 1;
  return frames;
}
