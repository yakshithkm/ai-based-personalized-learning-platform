import api from './client';
import i18n from '../i18n';
import { dataVersion, entries, referenceVersion } from './cacheStore';

// In-memory cache for read-only page data.
//  - identical requests already in flight share one network call
//  - a response is reused for 5 minutes (and never past midnight: streaks and daily counts roll over)
//  - any write (see api/client.js) invalidates everything, so data the user changed is re-read
//  - keys include the token and language, so one account never sees another's data
const MAX_AGE_MS = 5 * 60 * 1000;

// The subject list does not change when a student practises, so those writes leave it cached.
// A profile (target exam) or admin change does drop it; see api/client.js.
const REFERENCE_URLS = new Set(['/questions/subjects-topics']);
const versionOf = (url) => (REFERENCE_URLS.has(url) ? referenceVersion() : dataVersion());

const keyOf = (url, config) =>
  JSON.stringify([window.localStorage.getItem('token'), i18n.language, url, config?.params || null]);

const isFresh = (entry) =>
  entry.at && Date.now() - entry.at < MAX_AGE_MS && new Date(entry.at).toDateString() === new Date().toDateString();

// Last known data for a request, for painting a page at once. It may be older than MAX_AGE_MS
// (cachedGet then re-reads it quietly) but never predates a write.
export const peekQuery = (url, config) => {
  const entry = entries.get(keyOf(url, config));
  return entry && entry.version === versionOf(url) ? entry.data : undefined;
};

// Same result shape as api.get for the part pages use: resolves to { data }.
export const cachedGet = (url, config) => {
  const key = keyOf(url, config);
  const version = versionOf(url);
  const found = entries.get(key);
  const current = found && found.version === version ? found : undefined;

  if (current?.promise) return current.promise;
  if (current && isFresh(current)) return Promise.resolve({ data: current.data });

  const entry = { version, data: current?.data, at: current?.at };
  entry.promise = Promise.resolve(config ? api.get(url, config) : api.get(url)).then(
    (response) => {
      entry.promise = null;
      entry.data = response?.data;
      entry.at = Date.now();
      return response;
    },
    (error) => {
      entry.promise = null;
      throw error;
    }
  );
  entries.set(key, entry);
  return entry.promise;
};