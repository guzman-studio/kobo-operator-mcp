import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    expected: z.ZodOptional<z.ZodObject<{
        metric: z.ZodDefault<z.ZodEnum<{
            numerator: "numerator";
            denominator: "denominator";
        }>>;
        value: z.ZodNumber;
    }, z.core.$strip>>;
    outputPath: z.ZodOptional<z.ZodString>;
    unit: z.ZodOptional<z.ZodObject<{
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        auto: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>;
    universe: z.ZodOptional<z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        op: z.ZodEnum<{
            in: "in";
            gte: "gte";
            lte: "lte";
            contains: "contains";
            regex: "regex";
            gt: "gt";
            lt: "lt";
            eq: "eq";
            neq: "neq";
            not_in: "not_in";
            empty: "empty";
            not_empty: "not_empty";
            between: "between";
        }>;
        value: z.ZodOptional<z.ZodUnknown>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>>;
    numerator: z.ZodOptional<z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        op: z.ZodEnum<{
            in: "in";
            gte: "gte";
            lte: "lte";
            contains: "contains";
            regex: "regex";
            gt: "gt";
            lt: "lt";
            eq: "eq";
            neq: "neq";
            not_in: "not_in";
            empty: "empty";
            not_empty: "not_empty";
            between: "between";
        }>;
        value: z.ZodOptional<z.ZodUnknown>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>>;
    denominator: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"universe">, z.ZodArray<z.ZodObject<{
        field: z.ZodString;
        op: z.ZodEnum<{
            in: "in";
            gte: "gte";
            lte: "lte";
            contains: "contains";
            regex: "regex";
            gt: "gt";
            lt: "lt";
            eq: "eq";
            neq: "neq";
            not_in: "not_in";
            empty: "empty";
            not_empty: "not_empty";
            between: "between";
        }>;
        value: z.ZodOptional<z.ZodUnknown>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, z.ZodNumber]>>;
    excludeStatuses: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
        unset: "unset";
    }>>>;
    projectUid: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type Input = z.infer<typeof inputSchema>;
export declare function createKoboIndicatorTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        expected: z.ZodOptional<z.ZodObject<{
            metric: z.ZodDefault<z.ZodEnum<{
                numerator: "numerator";
                denominator: "denominator";
            }>>;
            value: z.ZodNumber;
        }, z.core.$strip>>;
        outputPath: z.ZodOptional<z.ZodString>;
        unit: z.ZodOptional<z.ZodObject<{
            fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
            auto: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
        universe: z.ZodOptional<z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            op: z.ZodEnum<{
                in: "in";
                gte: "gte";
                lte: "lte";
                contains: "contains";
                regex: "regex";
                gt: "gt";
                lt: "lt";
                eq: "eq";
                neq: "neq";
                not_in: "not_in";
                empty: "empty";
                not_empty: "not_empty";
                between: "between";
            }>;
            value: z.ZodOptional<z.ZodUnknown>;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>>;
        numerator: z.ZodOptional<z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            op: z.ZodEnum<{
                in: "in";
                gte: "gte";
                lte: "lte";
                contains: "contains";
                regex: "regex";
                gt: "gt";
                lt: "lt";
                eq: "eq";
                neq: "neq";
                not_in: "not_in";
                empty: "empty";
                not_empty: "not_empty";
                between: "between";
            }>;
            value: z.ZodOptional<z.ZodUnknown>;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>>;
        denominator: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"universe">, z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            op: z.ZodEnum<{
                in: "in";
                gte: "gte";
                lte: "lte";
                contains: "contains";
                regex: "regex";
                gt: "gt";
                lt: "lt";
                eq: "eq";
                neq: "neq";
                not_in: "not_in";
                empty: "empty";
                not_empty: "not_empty";
                between: "between";
            }>;
            value: z.ZodOptional<z.ZodUnknown>;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>, z.ZodNumber]>>;
        excludeStatuses: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
            unset: "unset";
        }>>>;
        projectUid: z.ZodOptional<z.ZodString>;
        name: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: Input, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
