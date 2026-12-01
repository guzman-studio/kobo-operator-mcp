import type {
  KoboEffectivePermissions,
  KoboPermissionAssignment,
  KoboPermissionInfo,
  KoboProject,
} from "../types.js";
import type { KoboApiClient } from "./client.js";

function normalizeUsername(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const match = value.match(/\/users\/([^/]+)\/?$/u);
  return match?.[1] ?? value;
}

function extractPermissionCode(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const match = value.match(/\/permissions\/([^/]+)\/?$/u);
  return match?.[1] ?? value.split("/").filter(Boolean).pop();
}

function buildPermissionUrl(baseUrl: string, permission: string): string {
  return new URL(`/api/v2/permissions/${permission}/`, `${baseUrl}/`).toString();
}

function buildUserUrl(baseUrl: string, username: string): string {
  return new URL(`/api/v2/users/${username}/`, `${baseUrl}/`).toString();
}

function deduplicatePermissions(
  assignments: Array<KoboPermissionAssignment | KoboPermissionInfo>,
): string[] {
  return [
    ...new Set(
      assignments
        .map((assignment) => extractPermissionCode(assignment.permission))
        .filter((value): value is string => Boolean(value)),
    ),
  ];
}

export class PermissionsApi {
  public constructor(
    private readonly client: KoboApiClient,
    private readonly baseUrl: string,
  ) {}

  public async listPermissions(projectUid: string): Promise<KoboPermissionAssignment[]> {
    return this.client.getAllPages<KoboPermissionAssignment>(
      `/api/v2/assets/${projectUid}/permission-assignments/`,
    );
  }

  public async grantPermission(
    projectUid: string,
    username: string,
    permissions: string[],
    rowLevelFilter?: {
      type: "by_user" | "by_condition";
      usernames?: string[];
      field?: string;
      value?: string;
    },
  ): Promise<KoboPermissionAssignment[]> {
    const created: KoboPermissionAssignment[] = [];

    for (const permission of permissions) {
      const partialPermissions =
        rowLevelFilter?.type === "by_user"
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

      created.push(
        await this.client.post<KoboPermissionAssignment>(
          `/api/v2/assets/${projectUid}/permission-assignments/`,
          {
            user: buildUserUrl(this.baseUrl, username),
            permission: buildPermissionUrl(this.baseUrl, permission),
            ...(partialPermissions ? { partial_permissions: partialPermissions } : {}),
          },
        ),
      );
    }

    return created;
  }

  public async revokePermission(
    projectUid: string,
    username: string,
    permissions?: string[],
  ): Promise<{ removed: number; total: number }> {
    const assignments = await this.listPermissions(projectUid);
    const matching = assignments.filter((assignment) => {
      const assignmentUser = normalizeUsername(
        typeof assignment.user === "string" ? assignment.user : assignment.username,
      );
      const permissionValue = extractPermissionCode(String(assignment.permission ?? ""));
      return (
        assignmentUser === username &&
        (!permissions || permissions.some((permission) => permissionValue === permission))
      );
    });

    for (const assignment of matching) {
      await this.client.delete(
        `/api/v2/assets/${projectUid}/permission-assignments/${assignment.id}/`,
      );
    }

    return {
      removed: matching.length,
      total: assignments.length,
    };
  }

  public async copyTeam(
    sourceProjectUid: string,
    targetProjectUid: string,
  ): Promise<{ copied: number }> {
    const sourceAssignments = await this.listPermissions(sourceProjectUid);
    let copied = 0;

    for (const assignment of sourceAssignments) {
      const username = normalizeUsername(
        typeof assignment.user === "string" ? assignment.user : assignment.username,
      );
      const permission = extractPermissionCode(String(assignment.permission ?? ""));

      if (!username || !permission) {
        continue;
      }

      await this.grantPermission(targetProjectUid, username, [permission]);
      copied += 1;
    }

    return { copied };
  }

  public async getEffectivePermissions(projectUid: string): Promise<KoboEffectivePermissions> {
    const [project, assignments] = await Promise.all([
      this.client.get<KoboProject>(`/api/v2/assets/${projectUid}/`),
      this.listPermissions(projectUid),
    ]);

    const currentAssignments = Array.isArray(project.permissions) ? project.permissions : [];
    const anonymousAssignments = assignments.filter((assignment) => {
      const username = normalizeUsername(
        typeof assignment.user === "string" ? assignment.user : assignment.username,
      );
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

  public async updateSharingSettings(
    projectUid: string,
    changes: {
      allowAnonymousSubmission?: boolean;
      publicForm?: boolean;
      publicSubmissions?: boolean;
    },
  ): Promise<KoboEffectivePermissions> {
    const current = await this.getEffectivePermissions(projectUid);
    const desired = {
      allowAnonymousSubmission:
        changes.allowAnonymousSubmission ?? current.anonymousAccess.allowAnonymousSubmission,
      publicForm: changes.publicForm ?? current.anonymousAccess.publicForm,
      publicSubmissions: changes.publicSubmissions ?? current.anonymousAccess.publicSubmissions,
    };

    if (desired.publicSubmissions) {
      desired.publicForm = true;
    }

    const mapping: Array<[keyof typeof desired, string]> = [
      ["allowAnonymousSubmission", "add_submissions"],
      ["publicForm", "view_asset"],
      ["publicSubmissions", "view_submissions"],
    ];

    const currentCodes = new Set(
      current.assignments
        .filter((assignment) => {
          const username = normalizeUsername(
            typeof assignment.user === "string" ? assignment.user : assignment.username,
          );
          return username === "AnonymousUser";
        })
        .map((assignment) => extractPermissionCode(String(assignment.permission ?? "")))
        .filter(Boolean),
    );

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
