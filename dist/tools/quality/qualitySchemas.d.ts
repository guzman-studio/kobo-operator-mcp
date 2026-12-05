import { z } from "zod";
import type { QualityPlan } from "../../utils/qualityEngine.js";
export declare const ruleSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"required">;
    field: z.ZodString;
    onFail: z.ZodOptional<z.ZodEnum<{
        not_approved: "not_approved";
        hold: "hold";
    }>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"format">;
    field: z.ZodString;
    normalize: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        trim: "trim";
        collapse_spaces: "collapse_spaces";
        lowercase: "lowercase";
        uppercase: "uppercase";
        digits_only: "digits_only";
        remove_separators: "remove_separators";
        strip_accents: "strip_accents";
        title_case: "title_case";
    }>>>;
    pattern: z.ZodOptional<z.ZodString>;
    length: z.ZodOptional<z.ZodObject<{
        min: z.ZodOptional<z.ZodNumber>;
        max: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
    onFail: z.ZodOptional<z.ZodEnum<{
        not_approved: "not_approved";
        hold: "hold";
    }>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"allowed">;
    field: z.ZodString;
    values: z.ZodArray<z.ZodString>;
    aliases: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    onFail: z.ZodOptional<z.ZodEnum<{
        not_approved: "not_approved";
        hold: "hold";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"range">;
    field: z.ZodString;
    min: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    max: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
    onFail: z.ZodOptional<z.ZodEnum<{
        not_approved: "not_approved";
        hold: "hold";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"date_order">;
    before: z.ZodString;
    after: z.ZodString;
    onFail: z.ZodOptional<z.ZodEnum<{
        not_approved: "not_approved";
        hold: "hold";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"regex_replace">;
    field: z.ZodString;
    pattern: z.ZodString;
    replacement: z.ZodString;
    flags: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"set_value">;
    field: z.ZodString;
    value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean]>;
    when: z.ZodOptional<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        isEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
}, z.core.$strip>], "kind">;
export declare const referenceInputSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    filePath: z.ZodString;
    sheet: z.ZodOptional<z.ZodString>;
    keyColumn: z.ZodString;
    recordKeyField: z.ZodString;
    compare: z.ZodArray<z.ZodObject<{
        recordField: z.ZodString;
        referenceColumn: z.ZodString;
        mode: z.ZodOptional<z.ZodEnum<{
            name: "name";
            exact: "exact";
        }>>;
        fixFromReference: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    requireKeyInReference: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const planShape: {
    rules: z.ZodOptional<z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"required">;
        field: z.ZodString;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
        note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"format">;
        field: z.ZodString;
        normalize: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            trim: "trim";
            collapse_spaces: "collapse_spaces";
            lowercase: "lowercase";
            uppercase: "uppercase";
            digits_only: "digits_only";
            remove_separators: "remove_separators";
            strip_accents: "strip_accents";
            title_case: "title_case";
        }>>>;
        pattern: z.ZodOptional<z.ZodString>;
        length: z.ZodOptional<z.ZodObject<{
            min: z.ZodOptional<z.ZodNumber>;
            max: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strip>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
        note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"allowed">;
        field: z.ZodString;
        values: z.ZodArray<z.ZodString>;
        aliases: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"range">;
        field: z.ZodString;
        min: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        max: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"date_order">;
        before: z.ZodString;
        after: z.ZodString;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"regex_replace">;
        field: z.ZodString;
        pattern: z.ZodString;
        replacement: z.ZodString;
        flags: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"set_value">;
        field: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean]>;
        when: z.ZodOptional<z.ZodObject<{
            field: z.ZodString;
            equals: z.ZodOptional<z.ZodString>;
            isEmpty: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
    }, z.core.$strip>], "kind">>>;
    identity: z.ZodOptional<z.ZodObject<{
        keyFields: z.ZodArray<z.ZodString>;
        confirmFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        keep: z.ZodOptional<z.ZodEnum<{
            most_complete: "most_complete";
            earliest: "earliest";
            latest: "latest";
        }>>;
        sameThreshold: z.ZodOptional<z.ZodNumber>;
        flagSameConfirmDifferentKey: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    references: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodOptional<z.ZodString>;
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        keyColumn: z.ZodString;
        recordKeyField: z.ZodString;
        compare: z.ZodArray<z.ZodObject<{
            recordField: z.ZodString;
            referenceColumn: z.ZodString;
            mode: z.ZodOptional<z.ZodEnum<{
                name: "name";
                exact: "exact";
            }>>;
            fixFromReference: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
        requireKeyInReference: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>>;
    minFixConfidence: z.ZodOptional<z.ZodEnum<{
        alta: "alta";
        media: "media";
        baja: "baja";
    }>>;
    excludeStatuses: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
        unset: "unset";
    }>>>;
    sameThreshold: z.ZodOptional<z.ZodNumber>;
    probableThreshold: z.ZodOptional<z.ZodNumber>;
    ignoreFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    auto: z.ZodOptional<z.ZodBoolean>;
    displayFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
};
declare const planObject: z.ZodObject<{
    rules: z.ZodOptional<z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"required">;
        field: z.ZodString;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
        note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"format">;
        field: z.ZodString;
        normalize: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            trim: "trim";
            collapse_spaces: "collapse_spaces";
            lowercase: "lowercase";
            uppercase: "uppercase";
            digits_only: "digits_only";
            remove_separators: "remove_separators";
            strip_accents: "strip_accents";
            title_case: "title_case";
        }>>>;
        pattern: z.ZodOptional<z.ZodString>;
        length: z.ZodOptional<z.ZodObject<{
            min: z.ZodOptional<z.ZodNumber>;
            max: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strip>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
        note: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"allowed">;
        field: z.ZodString;
        values: z.ZodArray<z.ZodString>;
        aliases: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"range">;
        field: z.ZodString;
        min: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        max: z.ZodOptional<z.ZodUnion<readonly [z.ZodNumber, z.ZodString]>>;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"date_order">;
        before: z.ZodString;
        after: z.ZodString;
        onFail: z.ZodOptional<z.ZodEnum<{
            not_approved: "not_approved";
            hold: "hold";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"regex_replace">;
        field: z.ZodString;
        pattern: z.ZodString;
        replacement: z.ZodString;
        flags: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"set_value">;
        field: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean]>;
        when: z.ZodOptional<z.ZodObject<{
            field: z.ZodString;
            equals: z.ZodOptional<z.ZodString>;
            isEmpty: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
    }, z.core.$strip>], "kind">>>;
    identity: z.ZodOptional<z.ZodObject<{
        keyFields: z.ZodArray<z.ZodString>;
        confirmFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        keep: z.ZodOptional<z.ZodEnum<{
            most_complete: "most_complete";
            earliest: "earliest";
            latest: "latest";
        }>>;
        sameThreshold: z.ZodOptional<z.ZodNumber>;
        flagSameConfirmDifferentKey: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    references: z.ZodOptional<z.ZodArray<z.ZodObject<{
        name: z.ZodOptional<z.ZodString>;
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        keyColumn: z.ZodString;
        recordKeyField: z.ZodString;
        compare: z.ZodArray<z.ZodObject<{
            recordField: z.ZodString;
            referenceColumn: z.ZodString;
            mode: z.ZodOptional<z.ZodEnum<{
                name: "name";
                exact: "exact";
            }>>;
            fixFromReference: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
        requireKeyInReference: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>>;
    minFixConfidence: z.ZodOptional<z.ZodEnum<{
        alta: "alta";
        media: "media";
        baja: "baja";
    }>>;
    excludeStatuses: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
        unset: "unset";
    }>>>;
    sameThreshold: z.ZodOptional<z.ZodNumber>;
    probableThreshold: z.ZodOptional<z.ZodNumber>;
    ignoreFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    auto: z.ZodOptional<z.ZodBoolean>;
    displayFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type PlanInput = z.infer<typeof planObject>;
export declare function buildPlan(input: PlanInput): Promise<QualityPlan>;
export {};
