/**
 * Runs `worker(item, index)` for every item with at most `limit` in flight.
 * A failing worker does not stop the others (errors are the worker's responsibility).
 * Resolves when all items are processed.
 */
export const forEachWithConcurrency = async (items, limit, worker) => {
  const list = Array.isArray(items) ? items : [];
  let next = 0;
  const runLane = async () => {
    while (next < list.length) {
      const index = next;
      next += 1;
      try {
        await worker(list[index], index);
      } catch {
        // Swallowed by design: one item must not block the rest.
      }
    }
  };
  const lanes = Math.max(1, Math.min(limit, list.length));
  await Promise.all(Array.from({ length: lanes }, runLane));
};
