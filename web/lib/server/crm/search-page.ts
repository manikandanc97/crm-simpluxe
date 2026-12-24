/**
 * Search tenant-scoped candidates in stable order when matching depends on
 * encrypted fields. Keep only the requested matching rows in memory.
 */
export async function searchPage<T extends { id: string }>(
  fetchBatch: (take: number, after?: string) => Promise<T[]>,
  matches: (row: T) => boolean,
  skip: number,
  limit: number
) {
  const batchSize = 250;
  const rows: T[] = [];
  let total = 0;
  let after: string | undefined;
  for (;;) {
    const batch = await fetchBatch(batchSize, after);
    for (const row of batch) {
      if (!matches(row)) continue;
      if (total >= skip && rows.length < limit) rows.push(row);
      total++;
    }
    if (batch.length < batchSize) return { rows, total };
    after = batch[batch.length - 1].id;
  }
}
