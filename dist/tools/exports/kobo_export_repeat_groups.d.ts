import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboExportRepeatGroupsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        groupName: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        groupName: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
