import { createKoboExportDataTool } from "./exports/kobo_export_data.js";
import { createKoboExportRepeatGroupsTool } from "./exports/kobo_export_repeat_groups.js";
import { createKoboGetSyncUrlTool } from "./exports/kobo_get_sync_url.js";
import { createKoboGetMediaFileTool } from "./extras/kobo_get_media_file.js";
import { createKoboGetProjectSchemaTool } from "./extras/kobo_get_project_schema.js";
import { createKoboHealthcheckTool } from "./extras/kobo_healthcheck.js";
import { createKoboListSubmissionMediaTool } from "./extras/kobo_list_submission_media.js";
import { createKoboResolveProjectTool } from "./extras/kobo_resolve_project.js";
import { createKoboSetValidationStatusTool } from "./extras/kobo_set_validation_status.js";
import { createKoboCreateFormFileTool } from "./forms/kobo_create_form_file.js";
import { createKoboCreateFormNlTool } from "./forms/kobo_create_form_nl.js";
import { createKoboDeployFormTool } from "./forms/kobo_deploy_form.js";
import { createKoboRedeployFormTool } from "./forms/kobo_redeploy_form.js";
import { createKoboValidateXlsformTool } from "./forms/kobo_validate_xlsform.js";
import { createKoboGetAccountLogsTool } from "./logs/kobo_get_account_logs.js";
import { createKoboGetProjectLogsTool } from "./logs/kobo_get_project_logs.js";
import { createKoboCopyTeamTool } from "./permissions/kobo_copy_team.js";
import { createKoboGrantPermissionTool } from "./permissions/kobo_grant_permission.js";
import { createKoboListPermissionsTool } from "./permissions/kobo_list_permissions.js";
import { createKoboRevokePermissionTool } from "./permissions/kobo_revoke_permission.js";
import { createKoboArchiveProjectTool } from "./projects/kobo_archive_project.js";
import { createKoboCloneProjectTool } from "./projects/kobo_clone_project.js";
import { createKoboCreateProjectTool } from "./projects/kobo_create_project.js";
import { createKoboListProjectsTool } from "./projects/kobo_list_projects.js";
import { createKoboTransferOwnershipTool } from "./projects/kobo_transfer_ownership.js";
import { createKoboBulkDeleteTool } from "./submissions/kobo_bulk_delete.js";
import { createKoboBulkEditTool } from "./submissions/kobo_bulk_edit.js";
import { createKoboDeleteSubmissionTool } from "./submissions/kobo_delete_submission.js";
import { createKoboEditSubmissionTool } from "./submissions/kobo_edit_submission.js";
import { createKoboGetSubmissionTool } from "./submissions/kobo_get_submission.js";
import { createKoboSearchSubmissionsTool } from "./submissions/kobo_search_submissions.js";
export function createToolRegistry(services) {
    return [
        createKoboListProjectsTool(services),
        createKoboCreateProjectTool(services),
        createKoboArchiveProjectTool(services),
        createKoboCloneProjectTool(services),
        createKoboTransferOwnershipTool(services),
        createKoboCreateFormNlTool(services),
        createKoboCreateFormFileTool(services),
        createKoboDeployFormTool(services),
        createKoboRedeployFormTool(services),
        createKoboValidateXlsformTool(services),
        createKoboSearchSubmissionsTool(services),
        createKoboGetSubmissionTool(services),
        createKoboEditSubmissionTool(services),
        createKoboBulkEditTool(services),
        createKoboDeleteSubmissionTool(services),
        createKoboBulkDeleteTool(services),
        createKoboListPermissionsTool(services),
        createKoboGrantPermissionTool(services),
        createKoboRevokePermissionTool(services),
        createKoboCopyTeamTool(services),
        createKoboExportDataTool(services),
        createKoboGetSyncUrlTool(services),
        createKoboExportRepeatGroupsTool(services),
        createKoboGetProjectLogsTool(services),
        createKoboGetAccountLogsTool(services),
        createKoboHealthcheckTool(services),
        createKoboResolveProjectTool(services),
        createKoboGetProjectSchemaTool(services),
        createKoboSetValidationStatusTool(services),
        createKoboListSubmissionMediaTool(services),
        createKoboGetMediaFileTool(services),
    ];
}
//# sourceMappingURL=index.js.map