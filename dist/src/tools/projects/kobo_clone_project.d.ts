import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCloneProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        sourceProjectUid: z.ZodString;
        newName: z.ZodString;
        cloneData: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        sourceProjectUid: string;
        newName: string;
        cloneData: boolean;
    }, {
        sourceProjectUid: string;
        newName: string;
        cloneData?: boolean | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        sourceProjectUid: z.ZodString;
        newName: z.ZodString;
        cloneData: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        sourceProjectUid: string;
        newName: string;
        cloneData: boolean;
    }, {
        sourceProjectUid: string;
        newName: string;
        cloneData?: boolean | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
