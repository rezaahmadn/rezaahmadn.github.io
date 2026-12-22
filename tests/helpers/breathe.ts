/** Lets a test worker answer vitest, which gives up on one that is silent for a minute. */
export const breathe = (): Promise<void> => new Promise((done) => setImmediate(done));
