export type RankingMargin = string | number | null | undefined;

export interface RankingOrderKey {
  margin: RankingMargin;
  rank: number;
}

export function compareRankingOrder(a: RankingOrderKey, b: RankingOrderKey): number;
export function orderByMargin<T>(
  items: readonly T[],
  read?: (item: T) => RankingOrderKey,
): T[];
