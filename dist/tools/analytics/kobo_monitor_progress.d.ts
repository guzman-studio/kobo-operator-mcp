import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    groupBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
    dateField: z.ZodOptional<z.ZodString>;
    period: z.ZodDefault<z.ZodEnum<{
        day: "day";
        week: "week";
        month: "month";
    }>>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
    target: z.ZodOptional<z.ZodNumber>;
    targetByGroup: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    includeQuality: z.ZodDefault<z.ZodBoolean>;
    outputPath: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type Input = z.infer<typeof inputSchema>;
export declare function createKoboMonitorProgressTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        groupBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        dateField: z.ZodOptional<z.ZodString>;
        period: z.ZodDefault<z.ZodEnum<{
            day: "day";
            week: "week";
            month: "month";
        }>>;
        from: z.ZodOptional<z.ZodString>;
        to: z.ZodOptional<z.ZodString>;
        target: z.ZodOptional<z.ZodNumber>;
        targetByGroup: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
        includeQuality: z.ZodDefault<z.ZodBoolean>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: Input, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
