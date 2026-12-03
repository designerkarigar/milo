/**
 * Maps `items` through async `fn` with at most `limit` calls in flight; results keep input order.
 * A rejected call yields `undefined` for that item instead of failing the whole batch.
 */
export const mapWithConcurrency = async (items, limit, fn) => {
  const list = Array.from(items || []);
  const results = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next;
      next += 1;
      try {
        results[i] = await fn(list[i], i);
      } catch {
        results[i] = undefined;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), list.length) }, worker));
  return results;
};
