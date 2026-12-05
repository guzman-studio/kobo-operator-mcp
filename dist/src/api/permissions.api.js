function normalizeUsername(value) {
    if (!value) {
        return undefined;
    }
    const match = value.match(/\/users\/([^/]+)\/?$/u);
    return match?.[1] ?? value;
}
function buildPermissionUrl(baseUrl, permission) {
    return new URL(`/api/v2/permissions/${permission}/`, `${baseUrl}/`).toString();
}
function buildUserUrl(baseUrl, username) {
    return new URL(`/api/v2/users/${username}/`, `${baseUrl}/`).toString();
}
export class PermissionsApi {
    client;
    baseUrl;
    constructor(client, baseUrl) {
        this.client = client;
        this.baseUrl = baseUrl;
    }
    async listPermissions(projectUid) {
        return this.client.getAllPages(`/api/v2/assets/${projectUid}/permission-assignments/`);
    }
    async grantPermission(projectUid, username, permissions, rowLevelFilter) {
        const created = [];
        for (const permission of permissions) {
            const partialPermissions = rowLevelFilter?.type === "by_user"
                ? [
                    {
                        permission: buildPermissionUrl(this.baseUrl, permission),
                        filters: [{ _submitted_by: { $in: rowLevelFilter.usernames ?? [] } }],
                    },
                ]
                : rowLevelFilter?.type === "by_condition" && rowLevelFilter.field && rowLevelFilter.value
                    ? [
                        {
                            permission: buildPermissionUrl(this.baseUrl, permission),
                            filters: [{ [rowLevelFilter.field]: rowLevelFilter.value }],
                        },
                    ]
                    : undefined;
            created.push(await this.client.post(`/api/v2/assets/${projectUid}/permission-assignments/`, {
                user: buildUserUrl(this.baseUrl, username),
                permission: buildPermissionUrl(this.baseUrl, permission),
                ...(partialPermissions ? { partial_permissions: partialPermissions } : {}),
            }));
        }
        return created;
    }
    async revokePermission(projectUid, username, permissions) {
        const assignments = await this.listPermissions(projectUid);
        const matching = assignments.filter((assignment) => {
            const assignmentUser = normalizeUsername(typeof assignment.user === "string" ? assignment.user : assignment.username);
            const permissionValue = String(assignment.permission ?? "");
            return (assignmentUser === username &&
                (!permissions || permissions.some((permission) => permissionValue.includes(permission))));
        });
        for (const assignment of matching) {
            await this.client.delete(`/api/v2/assets/${projectUid}/permission-assignments/${assignment.id}/`);
        }
        return {
            removed: matching.length,
            total: assignments.length,
        };
    }
    async copyTeam(sourceProjectUid, targetProjectUid) {
        const sourceAssignments = await this.listPermissions(sourceProjectUid);
        let copied = 0;
        for (const assignment of sourceAssignments) {
            const username = normalizeUsername(typeof assignment.user === "string" ? assignment.user : assignment.username);
            const permissionUrl = String(assignment.permission ?? "");
            const permission = permissionUrl.split("/").filter(Boolean).pop();
            if (!username || !permission) {
                continue;
            }
            await this.grantPermission(targetProjectUid, username, [permission]);
            copied += 1;
        }
        return { copied };
    }
}
//# sourceMappingURL=permissions.api.js.map