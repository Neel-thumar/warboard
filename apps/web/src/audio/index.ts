import { createAudio } from './engine';

export { createAudio } from './engine';
/** The app-wide engine. Silent until unlock() is called from a user gesture. */
export const audio = createAudio();
