import { test, expect } from 'vitest';
import { createAudio } from '../src/audio/audio.js';

test('audio is inert but safe without AudioContext', () => {
  const a = createAudio();
  expect(() => {
    a.unlock();
    a.setVolume('music', 0.3);
    a.setMood(1);
    a.ui('click');
    a.handle({ type: 'destroyed', x: 1, y: 1, size: 3 }, { x: 0, y: 0, zoom: 1 });
    a.update(0.016);
  }).not.toThrow();
  expect(a.getVolume('music')).toBe(0.3);
});
