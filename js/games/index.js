// To add a game: write a module with the same shape as the others and list it here.
import rumble from './rumble.js';
import butter from './butter.js';
import pepper from './pepper.js';
import crumbs from './crumbs.js';
import sprint from './sprint.js';
import tennis from './tennis.js';

// Shake Sprint is switched off: shaking doesn't register on iPhones yet. Add 'sprint' back to ORDER to bring it back.
export const GAMES = { rumble, butter, pepper, crumbs, sprint, tennis };
export const ORDER = ['rumble', 'tennis', 'butter', 'pepper', 'crumbs'];
