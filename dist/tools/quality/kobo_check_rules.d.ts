import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare const ruleSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    type: z.ZodLiteral<"required">;
    field: z.ZodString;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"pattern">;
    field: z.ZodString;
    pattern: z.ZodString;
    mode: z.ZodOptional<z.ZodEnum<{
        must_match: "must_match";
        must_not_match: "must_not_match";
    }>>;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"placeholder">;
    field: z.ZodString;
    values: z.ZodOptional<z.ZodArray<z.ZodString>>;
    repeatedDigits: z.ZodOptional<z.ZodBoolean>;
    minLength: z.ZodOptional<z.ZodNumber>;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"date">;
    field: z.ZodString;
    min: z.ZodOptional<z.ZodString>;
    max: z.ZodOptional<z.ZodString>;
    invalidAs: z.ZodOptional<z.ZodArray<z.ZodString>>;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"duplicate">;
    fields: z.ZodArray<z.ZodString>;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"count">;
    parts: z.ZodArray<z.ZodString>;
    total: z.ZodOptional<z.ZodString>;
    repeat: z.ZodOptional<z.ZodString>;
    id: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        equals: z.ZodOptional<z.ZodString>;
        notEquals: z.ZodOptional<z.ZodString>;
        in: z.ZodOptional<z.ZodArray<z.ZodString>>;
        notEmpty: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>]>>;
}, z.core.$strip>], "type">;
/**
 * Revisa la calidad de los datos de CUALQUIER proyecto con reglas descritas en datos (campo vacío,
 * patrón, valor de relleno, fechas imposibles, claves repetidas, conteos que no cuadran), incluso dentro
 * de grupos repetibles con `[*]`. No modifica nada.
 */
export declare function createKoboCheckRulesTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        rules: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            type: z.ZodLiteral<"required">;
            field: z.ZodString;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"pattern">;
            field: z.ZodString;
            pattern: z.ZodString;
            mode: z.ZodOptional<z.ZodEnum<{
                must_match: "must_match";
                must_not_match: "must_not_match";
            }>>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"placeholder">;
            field: z.ZodString;
            values: z.ZodOptional<z.ZodArray<z.ZodString>>;
            repeatedDigits: z.ZodOptional<z.ZodBoolean>;
            minLength: z.ZodOptional<z.ZodNumber>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"date">;
            field: z.ZodString;
            min: z.ZodOptional<z.ZodString>;
            max: z.ZodOptional<z.ZodString>;
            invalidAs: z.ZodOptional<z.ZodArray<z.ZodString>>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"duplicate">;
            fields: z.ZodArray<z.ZodString>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"count">;
            parts: z.ZodArray<z.ZodString>;
            total: z.ZodOptional<z.ZodString>;
            repeat: z.ZodOptional<z.ZodString>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>], "type">>;
        labelField: z.ZodOptional<z.ZodString>;
        validationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        sampleSize: z.ZodDefault<z.ZodNumber>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        rules: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            type: z.ZodLiteral<"required">;
            field: z.ZodString;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"pattern">;
            field: z.ZodString;
            pattern: z.ZodString;
            mode: z.ZodOptional<z.ZodEnum<{
                must_match: "must_match";
                must_not_match: "must_not_match";
            }>>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"placeholder">;
            field: z.ZodString;
            values: z.ZodOptional<z.ZodArray<z.ZodString>>;
            repeatedDigits: z.ZodOptional<z.ZodBoolean>;
            minLength: z.ZodOptional<z.ZodNumber>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"date">;
            field: z.ZodString;
            min: z.ZodOptional<z.ZodString>;
            max: z.ZodOptional<z.ZodString>;
            invalidAs: z.ZodOptional<z.ZodArray<z.ZodString>>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"duplicate">;
            fields: z.ZodArray<z.ZodString>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>, z.ZodObject<{
            type: z.ZodLiteral<"count">;
            parts: z.ZodArray<z.ZodString>;
            total: z.ZodOptional<z.ZodString>;
            repeat: z.ZodOptional<z.ZodString>;
            id: z.ZodOptional<z.ZodString>;
            message: z.ZodOptional<z.ZodString>;
            when: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>, z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                equals: z.ZodOptional<z.ZodString>;
                notEquals: z.ZodOptional<z.ZodString>;
                in: z.ZodOptional<z.ZodArray<z.ZodString>>;
                notEmpty: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strip>>]>>;
        }, z.core.$strip>], "type">>;
        labelField: z.ZodOptional<z.ZodString>;
        validationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        sampleSize: z.ZodDefault<z.ZodNumber>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
