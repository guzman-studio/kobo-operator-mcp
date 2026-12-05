export declare function searchWithFuse<TItem extends Record<string, unknown>>(items: TItem[], query: string, keys: string[], threshold?: number): Array<{
    item: TItem;
    score: number;
}>;
