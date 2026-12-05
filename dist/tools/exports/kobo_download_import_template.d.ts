import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboDownloadImportTemplateTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodDefault<z.ZodEnum<{
            xlsx: "xlsx";
            csv: "csv";
        }>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodDefault<z.ZodEnum<{
            xlsx: "xlsx";
            csv: "csv";
        }>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
