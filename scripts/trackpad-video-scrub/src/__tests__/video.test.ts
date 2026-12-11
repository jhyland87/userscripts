// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deltaXInPixels, findVideoAt, isUsable, secondsPerPixelFor, seekRange } from '../video';

interface FakeVideoOptions {
  readonly duration?: number;
  readonly readyState?: number;
  readonly rect?: { left: number; top: number; width: number; height: number };
}

const fakeVideo = ({
  duration = 600,
  readyState = 4,
  rect = { left: 0, top: 0, width: 640, height: 360 },
}: FakeVideoOptions = {}): HTMLVideoElement => {
  const video = document.createElement('video');
  Object.defineProperty(video, 'duration', { value: duration });
  Object.defineProperty(video, 'readyState', { value: readyState });
  Object.defineProperty(video, 'seekable', {
    value: { length: 1, start: () => 0, end: () => duration },
  });
  video.getBoundingClientRect = () =>
    ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }) as DOMRect;
  document.body.append(video);
  return video;
};

beforeEach(() => {
  document.body.innerHTML = '';
  Reflect.set(document, 'elementsFromPoint', () => []);
});

afterEach(() => vi.restoreAllMocks());

describe('seekRange', () => {
  it('uses the seekable range', () => {
    expect(seekRange(fakeVideo({ duration: 90 }))).toEqual([0, 90]);
  });
});

describe('isUsable', () => {
  it.each([
    ['a normal player', {}, true],
    ['no metadata yet', { readyState: 0 }, false],
    ['an empty seek range', { duration: 0 }, false],
    ['a thumbnail-sized video', { rect: { left: 0, top: 0, width: 120, height: 80 } }, false],
  ])('%s → %s', (_label, options, expected) => {
    expect(isUsable(fakeVideo(options))).toBe(expected);
  });

  it('rejects a detached video', () => {
    const video = fakeVideo();
    video.remove();
    expect(isUsable(video)).toBe(false);
  });
});

describe('findVideoAt', () => {
  it('prefers a usable video from hit testing', () => {
    const video = fakeVideo();
    Reflect.set(document, 'elementsFromPoint', () => [document.createElement('div'), video]);
    expect(findVideoAt(10, 10)).toBe(video);
  });

  it('falls back to the smallest usable video containing the point', () => {
    fakeVideo({ rect: { left: 0, top: 0, width: 1200, height: 800 } });
    const small = fakeVideo({ rect: { left: 0, top: 0, width: 400, height: 300 } });
    expect(findVideoAt(50, 50)).toBe(small);
  });

  it('returns undefined when no video contains the point', () => {
    fakeVideo({ rect: { left: 0, top: 0, width: 400, height: 300 } });
    expect(findVideoAt(900, 900)).toBeUndefined();
  });
});

describe('deltaXInPixels', () => {
  it.each([
    [0, 5, 5],
    [1, 2, 32],
  ])('deltaMode %i, deltaX %d → %d px', (deltaMode, deltaX, expected) => {
    expect(deltaXInPixels(new WheelEvent('wheel', { deltaMode, deltaX }))).toBe(expected);
  });

  it('scales page deltas by the window width', () => {
    expect(deltaXInPixels(new WheelEvent('wheel', { deltaMode: 2, deltaX: 1 }))).toBe(
      window.innerWidth,
    );
  });
});

describe('secondsPerPixelFor', () => {
  it('uses the base speed for short videos', () => {
    expect(secondsPerPixelFor(fakeVideo({ duration: 60 }), new WheelEvent('wheel'))).toBeCloseTo(
      0.05,
    );
  });

  it('speeds up long videos, capped at the max boost', () => {
    expect(secondsPerPixelFor(fakeVideo({ duration: 480 }), new WheelEvent('wheel'))).toBeCloseTo(
      0.1,
    );
    expect(secondsPerPixelFor(fakeVideo({ duration: 1e6 }), new WheelEvent('wheel'))).toBeCloseTo(
      0.3,
    );
  });

  it('slows down while the fine modifier is held', () => {
    // happy-dom's WheelEvent ignores modifier keys in its init dict.
    const event = { altKey: true } as WheelEvent;
    expect(secondsPerPixelFor(fakeVideo({ duration: 60 }), event)).toBeCloseTo(0.01);
  });
});
