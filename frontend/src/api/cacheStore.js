// State behind api/queryCache.js. Kept apart from it so api/client.js can invalidate on writes
// without importing the module that imports the client.
const STAMP_KEY = 'tutormind:data-stamp';
const REFERENCE_KEY = 'tutormind:reference-stamp';

export const entries = new Map();
let generation = 0;

const readStamp = (key) => {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};

// Changes whenever data was written in this tab (generation) or in another one (stamp).
export const dataVersion = () => `${generation}:${readStamp(STAMP_KEY)}`;

const writeStamp = (key) => {
  try {
    window.localStorage.setItem(key, `${Date.now()}-${Math.random()}`);
  } catch {
    /* storage unavailable: this tab is still invalidated */
  }
};

// Reference data (the subject list) depends on the target exam and the question bank only.
let referenceGeneration = 0;
export const referenceVersion = () => `reference:${referenceGeneration}:${readStamp(REFERENCE_KEY)}`;

export const invalidateReference = () => {
  referenceGeneration += 1;
  writeStamp(REFERENCE_KEY);
};

export const clearQueryCache = () => {
  generation += 1;
  entries.clear();
};

// Entries are kept: their version no longer matches, so they are not reused (except
// reference data, see queryCache.js).
export const invalidateQueries = () => {
  generation += 1;
  writeStamp(STAMP_KEY);
};