function normalizeUsername(value) {
    if (!value) {
        return undefined;
    }
    const match = value.match(/\/users\/([^/]+)\/?$/u);
    return match?.[1] ?? value;
}
function extractPermissionCode(value) {
    if (!value) {
        return undefined;
    }
    const match = value.match(/\/permissions\/([^/]+)\/?$/u);
    return match?.[1] ?? value.split("/").filter(Boolean).pop();
}
function buildPermissionUrl(baseUrl, permission) {
    return new URL(`/api/v2/permissions/${permission}/`, `${baseUrl}/`).toString();
}
function buildUserUrl(baseUrl, username) {
    return new URL(`/api/v2/users/${username}/`, `${baseUrl}/`).toString();
}
function deduplicatePermissions(assignments) {
    return [
        ...new Set(assignments
            .map((assignment) => extractPermissionCode(assignment.permission))
            .filter((value) => Boolean(value))),
    ];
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
            const permissionValue = extractPermissionCode(String(assignment.permission ?? ""));
            return (assignmentUser === username &&
                (!permissions || permissions.some((permission) => permissionValue === permission)));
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
            const permission = extractPermissionCode(String(assignment.permission ?? ""));
            if (!username || !permission) {
                continue;
            }
            await this.grantPermission(targetProjectUid, username, [permission]);
            copied += 1;
        }
        return { copied };
    }
    async getEffectivePermissions(projectUid) {
        const [project, assignments] = await Promise.all([
            this.client.get(`/api/v2/assets/${projectUid}/`),
            this.listPermissions(projectUid),
        ]);
        const currentAssignments = Array.isArray(project.permissions) ? project.permissions : [];
        const anonymousAssignments = assignments.filter((assignment) => {
            const username = normalizeUsername(typeof assignment.user === "string" ? assignment.user : assignment.username);
            return username === "AnonymousUser";
        });
        const anonymousCodes = deduplicatePermissions(anonymousAssignments);
        const currentCodes = deduplicatePermissions(currentAssignments);
        return {
            currentUser: {
                codes: currentCodes,
                labels: currentAssignments
                    .map((assignment) => String(assignment.label ?? extractPermissionCode(assignment.permission) ?? ""))
                    .filter(Boolean),
            },
            anonymousAccess: {
                allowAnonymousSubmission: anonymousCodes.includes("add_submissions"),
                publicForm: anonymousCodes.includes("view_asset"),
                publicSubmissions: anonymousCodes.includes("view_submissions"),
            },
            assignments,
        };
    }
    async updateSharingSettings(projectUid, changes) {
        const current = await this.getEffectivePermissions(projectUid);
        const desired = {
            allowAnonymousSubmission: changes.allowAnonymousSubmission ?? current.anonymousAccess.allowAnonymousSubmission,
            publicForm: changes.publicForm ?? current.anonymousAccess.publicForm,
            publicSubmissions: changes.publicSubmissions ?? current.anonymousAccess.publicSubmissions,
        };
        if (desired.publicSubmissions) {
            desired.publicForm = true;
        }
        const mapping = [
            ["allowAnonymousSubmission", "add_submissions"],
            ["publicForm", "view_asset"],
            ["publicSubmissions", "view_submissions"],
        ];
        const currentCodes = new Set(current.assignments
            .filter((assignment) => {
            const username = normalizeUsername(typeof assignment.user === "string" ? assignment.user : assignment.username);
            return username === "AnonymousUser";
        })
            .map((assignment) => extractPermissionCode(String(assignment.permission ?? "")))
            .filter(Boolean));
        for (const [flag, permission] of mapping) {
            const shouldHave = desired[flag];
            const hasPermission = currentCodes.has(permission);
            if (shouldHave && !hasPermission) {
                await this.grantPermission(projectUid, "AnonymousUser", [permission]);
            }
            if (!shouldHave && hasPermission) {
                await this.revokePermission(projectUid, "AnonymousUser", [permission]);
            }
        }
        return this.getEffectivePermissions(projectUid);
    }
}
//# sourceMappingURL=permissions.api.js.map