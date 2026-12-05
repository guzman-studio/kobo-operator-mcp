import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCloneProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        sourceProjectUid: z.ZodString;
        newName: z.ZodString;
        cloneData: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        sourceProjectUid: z.ZodString;
        newName: z.ZodString;
        cloneData: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
