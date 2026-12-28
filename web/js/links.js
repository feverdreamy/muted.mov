import { SCENES } from './library.js';

export const slug = title => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const key = title => title === 'Event Horizon' ? 'blackhole' : slug(title);
export function linkedScene(hash) {
  const id = hash.slice(1).toLowerCase();
  return SCENES.findIndex(c => key(c.title) === id || slug(c.title) === id);
}
export const TOUR = ['Clear Water', 'Milk and Pearl', 'Copper Moon', 'Event Horizon'].map(t => SCENES.findIndex(c => c.title === t)), FIRST = TOUR[0];       // the plain address opens on the first, and the others follow in this order
export const sceneURL = i => location.origin + location.pathname + '#' + key(SCENES[i].title);
