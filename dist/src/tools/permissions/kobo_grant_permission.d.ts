import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGrantPermissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodArray<z.ZodEnum<["view_asset", "change_asset", "view_submissions", "add_submissions", "change_submissions", "validate_submissions", "delete_submissions", "manage_asset"]>, "many">;
        rowLevelFilter: z.ZodOptional<z.ZodObject<{
            type: z.ZodEnum<["by_user", "by_condition"]>;
            usernames: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
            field: z.ZodOptional<z.ZodString>;
            value: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        }, {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        }>>;
    }, "strip", z.ZodTypeAny, {
        username: string;
        permissions: ("view_asset" | "change_asset" | "view_submissions" | "add_submissions" | "change_submissions" | "validate_submissions" | "delete_submissions" | "manage_asset")[];
        projectUid?: string | undefined;
        rowLevelFilter?: {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        } | undefined;
    }, {
        username: string;
        permissions: ("view_asset" | "change_asset" | "view_submissions" | "add_submissions" | "change_submissions" | "validate_submissions" | "delete_submissions" | "manage_asset")[];
        projectUid?: string | undefined;
        rowLevelFilter?: {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        } | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodArray<z.ZodEnum<["view_asset", "change_asset", "view_submissions", "add_submissions", "change_submissions", "validate_submissions", "delete_submissions", "manage_asset"]>, "many">;
        rowLevelFilter: z.ZodOptional<z.ZodObject<{
            type: z.ZodEnum<["by_user", "by_condition"]>;
            usernames: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
            field: z.ZodOptional<z.ZodString>;
            value: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        }, {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        }>>;
    }, "strip", z.ZodTypeAny, {
        username: string;
        permissions: ("view_asset" | "change_asset" | "view_submissions" | "add_submissions" | "change_submissions" | "validate_submissions" | "delete_submissions" | "manage_asset")[];
        projectUid?: string | undefined;
        rowLevelFilter?: {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        } | undefined;
    }, {
        username: string;
        permissions: ("view_asset" | "change_asset" | "view_submissions" | "add_submissions" | "change_submissions" | "validate_submissions" | "delete_submissions" | "manage_asset")[];
        projectUid?: string | undefined;
        rowLevelFilter?: {
            type: "by_user" | "by_condition";
            value?: string | undefined;
            field?: string | undefined;
            usernames?: string[] | undefined;
        } | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
