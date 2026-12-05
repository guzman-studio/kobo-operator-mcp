export declare class LogicBuilder {
    inferRelevant(text: string, knownFields: string[]): string | undefined;
    inferConstraint(text: string): {
        constraint?: string;
        message?: string;
    };
    inferCalculation(text: string, knownFields: string[]): string | undefined;
    private matchKnownField;
}
