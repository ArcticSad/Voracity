// The First Hunger has three faces. A run shows from its first step which of them waits at the end.
export const FACES = {
  maw: {
    name: 'The Maw', place: 'The Maw of the First Hunger',
    desc: 'It roars at 70% and at 35%: the ground breaks around its Heart, a wave comes out of it, and spines grow under your front line.',
    roar: 'The First Hunger roars. The ground around its Heart swells.', marks: [0.7, 0.35], heart: 2.4,
  },
  mirror: {
    name: 'The Mirror', place: 'The Mirror of the First Hunger',
    desc: 'It wears three of your evolutions, and takes two more as it fails. Your dead stand up on its side, and at 70% and 35% it grows your best bodies for itself.',
    roar: 'The Mirror ripples. It is looking at what you brought.', marks: [0.7, 0.35], heart: 1.9,
  },
  hearts: {
    name: 'The Many-Hearted', place: 'The Many Hearts of the First Hunger',
    desc: 'Its Heart cannot be hurt while three Lesser Hearts beat far apart in the field. Each sends out bodies of its own until it is torn down.',
    roar: 'The last seal is broken. The Heart is bare, and it knows.', marks: [0.5], heart: 1.25,
  },
};
export const FACE_IDS = Object.keys(FACES);
export const MIRROR = { copies: 3, delay: 2.5, bodies: [5, 7], from: 270, every: 60, rise: [2, 3, 4] };
export const HEARTS = { spots: [[25, 21], [25, -21], [36, 0]], every: 65, from: 270, brood: { skitter: 2, quill: 1 }, wave: { skitter: 5, quill: 2 }, guard: { spine: 2 }, delay: 2.5 };
