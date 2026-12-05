import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCopyTeamTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        sourceProjectUid: z.ZodString;
        targetProjectUid: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        sourceProjectUid: z.ZodString;
        targetProjectUid: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
