// The floor plan. The game rules, the raccoons and the 3D museum all read the same numbers, in metres.
export const HALL = { x: 11, back: -6, front: 9, h: 9.9 };
export const CAMERA = { at: [0, 4.7, 16], look: [0, 3.5, -2], wide: .62 }; // wide: half the picture's width, one metre away
export const torchAt = (i, n) => [n < 2 ? 1.6 : -7.4 + 14.8 * i / (n - 1), 1.35, 12.6]; // roughly where people sit, just below the screen

// Things that block light and get in the way. r: round, w/d: square.
export const SOLID = [
  { x: -5.45, z: -2.4, r: .56, h: 9 }, { x: 5.45, z: -2.4, r: .56, h: 9 }, // columns
  { x: -9.7, z: 1.5, r: .56, h: 9 }, { x: 9.7, z: 1.5, r: .56, h: 9 },
  { x: 0, z: -2.1, w: 7.4, d: 2.3, h: .5 },                               // the dinosaur's stage
  { x: -6.9, z: 1.2, w: .95, d: .95, h: 1.25 }, { x: 6.9, z: 1.2, w: .95, d: .95, h: 1.25 }, // pedestals
  { x: -2.9, z: 2.9, w: .95, d: .95, h: 1.05 }, { x: 2.9, z: 2.9, w: .95, d: .95, h: 1.05 },
];
// What the raccoons came for. `from` is where a raccoon stands to take it.
export const TREASURES = [
  { id: 'duchess', name: 'The Duchess', at: [-8.55, 3.55, -5.86], from: [-8.4, -4.75], art: 0 },
  { id: 'sea', name: 'Moon Over Water', at: [-4.5, 3.6, -5.86], from: [-4.5, -4.75], art: 1 },
  { id: 'shapes', name: 'Untitled No. 7', at: [4.4, 3.6, -5.86], from: [4.4, -4.75], art: 2 },
  { id: 'supper', name: 'A Late Supper', at: [8.5, 3.55, -5.86], from: [8.4, -4.75], art: 3 },
  { id: 'crown', name: 'The crown', at: [-6.9, 1.25, 1.2], from: [-6.9, .15] },
  { id: 'gem', name: 'The blue diamond', at: [6.9, 1.25, 1.2], from: [6.9, .15] },
  { id: 'vase', name: 'The moon vase', at: [-2.9, 1.05, 2.9], from: [-2.9, 1.85] },
  { id: 'cat', name: 'The golden cat', at: [2.9, 1.05, 2.9], from: [2.9, 1.85] },
];
export const DOORS = [[-11.9, -.9], [11.9, -.9]]; // the dark archways on either side
export const SPOTS = [ // where a raccoon can walk
  [-10, -.9], [10, -.9], [-9.7, -4.6], [9.7, -4.6], [-7, -4.7], [7, -4.7], [-6.9, -2.4], [6.9, -2.4], [-2.2, -4.7], [0, -4.7], [2.2, -4.7],
  [-4.5, -.1], [4.5, -.1], [-1.6, .3], [1.6, .3], [0, 2.6], [-4.8, 3.2], [4.8, 3.2], [-8, 2.9], [8, 2.9], [-9.7, .3], [9.7, .3], [-1.2, 3.8], [1.2, 3.8],
];
