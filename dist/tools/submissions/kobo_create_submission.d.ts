import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCreateSubmissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        record: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        allowIncomplete: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        record: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        allowIncomplete: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
