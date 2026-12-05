import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGrantPermissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodArray<z.ZodEnum<{
            add_submissions: "add_submissions";
            view_asset: "view_asset";
            view_submissions: "view_submissions";
            change_asset: "change_asset";
            change_submissions: "change_submissions";
            validate_submissions: "validate_submissions";
            delete_submissions: "delete_submissions";
            manage_asset: "manage_asset";
        }>>;
        rowLevelFilter: z.ZodOptional<z.ZodObject<{
            type: z.ZodEnum<{
                by_user: "by_user";
                by_condition: "by_condition";
            }>;
            usernames: z.ZodOptional<z.ZodArray<z.ZodString>>;
            field: z.ZodOptional<z.ZodString>;
            value: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodArray<z.ZodEnum<{
            add_submissions: "add_submissions";
            view_asset: "view_asset";
            view_submissions: "view_submissions";
            change_asset: "change_asset";
            change_submissions: "change_submissions";
            validate_submissions: "validate_submissions";
            delete_submissions: "delete_submissions";
            manage_asset: "manage_asset";
        }>>;
        rowLevelFilter: z.ZodOptional<z.ZodObject<{
            type: z.ZodEnum<{
                by_user: "by_user";
                by_condition: "by_condition";
            }>;
            usernames: z.ZodOptional<z.ZodArray<z.ZodString>>;
            field: z.ZodOptional<z.ZodString>;
            value: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
