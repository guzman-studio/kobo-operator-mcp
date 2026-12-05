import type { KoboEffectivePermissions, KoboPermissionAssignment } from "../types.js";
import type { KoboApiClient } from "./client.js";
export declare class PermissionsApi {
    private readonly client;
    private readonly baseUrl;
    constructor(client: KoboApiClient, baseUrl: string);
    listPermissions(projectUid: string): Promise<KoboPermissionAssignment[]>;
    grantPermission(projectUid: string, username: string, permissions: string[], rowLevelFilter?: {
        type: "by_user" | "by_condition";
        usernames?: string[];
        field?: string;
        value?: string;
    }): Promise<KoboPermissionAssignment[]>;
    revokePermission(projectUid: string, username: string, permissions?: string[]): Promise<{
        removed: number;
        total: number;
    }>;
    copyTeam(sourceProjectUid: string, targetProjectUid: string): Promise<{
        copied: number;
    }>;
    getEffectivePermissions(projectUid: string): Promise<KoboEffectivePermissions>;
    updateSharingSettings(projectUid: string, changes: {
        allowAnonymousSubmission?: boolean;
        publicForm?: boolean;
        publicSubmissions?: boolean;
    }): Promise<KoboEffectivePermissions>;
}
