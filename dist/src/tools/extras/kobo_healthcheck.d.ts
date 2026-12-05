import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboHealthcheckTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{}, "strip", z.ZodTypeAny, {}, {}>;
    handler: () => Promise<import("../../types.js").KoboToolResult>;
};
