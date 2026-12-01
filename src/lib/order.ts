/**
 * Fractional ordering: moving an item only rewrites that item's `order`,
 * so a drag-and-drop costs one Firestore write instead of re-numbering the day.
 */
export function orderBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 1000;
  if (before === undefined) return (after as number) - 1000;
  if (after === undefined) return before + 1000;
  return (before + after) / 2;
}

export function orderAtEnd(orders: number[]): number {
  return orders.length ? Math.max(...orders) + 1000 : 1000;
}
