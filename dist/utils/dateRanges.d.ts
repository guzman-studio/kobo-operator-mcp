export interface DateRange {
    gte?: string;
    lte?: string;
}
export declare function parseRelativeDateRange(input: string, now?: Date): DateRange | undefined;
