import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboArchiveProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodString;
        action: z.ZodEnum<{
            archive: "archive";
            unarchive: "unarchive";
        }>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodString;
        action: z.ZodEnum<{
            archive: "archive";
            unarchive: "unarchive";
        }>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
