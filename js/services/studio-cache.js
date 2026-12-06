/**
 * Universe Studio — In-Memory Session Cache for Instant View Switching
 */

const dataStore = new Map();
const inflightStore = new Map();

/**
 * Returns cached data instantaneously when available, deduplicating concurrent fetches.
 * @template T
 * @param {string} key
 * @param {() => Promise<T>} fetcher
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<T>}
 */
export async function getCached(key, fetcher, { force = false } = {}) {
  if (!force && dataStore.has(key)) {
    return dataStore.get(key);
  }

  if (!force && inflightStore.has(key)) {
    return inflightStore.get(key);
  }

  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      dataStore.set(key, result);
      inflightStore.delete(key);
      return result;
    })
    .catch((err) => {
      inflightStore.delete(key);
      throw err;
    });

  inflightStore.set(key, promise);
  return promise;
}

/**
 * Invalidates one or more cache keys (or prefixes ending with '*').
 * @param {...string} keys
 */
export function invalidateCache(...keys) {
  for (const key of keys) {
    if (key.endsWith('*')) {
      const prefix = key.slice(0, -1);
      for (const existing of dataStore.keys()) {
        if (existing.startsWith(prefix)) {
          dataStore.delete(existing);
        }
      }
    } else {
      dataStore.delete(key);
    }
  }
}

export function clearAllStudioCache() {
  dataStore.clear();
  inflightStore.clear();
}
