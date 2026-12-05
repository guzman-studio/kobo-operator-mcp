import { createKoboDownloadImportTemplateTool } from "./exports/kobo_download_import_template.js";
import { createKoboExportDataTool } from "./exports/kobo_export_data.js";
import { createKoboExportDeleteTool } from "./exports/kobo_export_delete.js";
import { createKoboExportGetTool } from "./exports/kobo_export_get.js";
import { createKoboExportListTool } from "./exports/kobo_export_list.js";
import { createKoboExportRepeatGroupsTool } from "./exports/kobo_export_repeat_groups.js";
import { createKoboGetSyncUrlTool } from "./exports/kobo_get_sync_url.js";
import { createKoboFetchAttachmentsTool } from "./extras/kobo_fetch_attachments.js";
import { createKoboGetMediaFileTool } from "./extras/kobo_get_media_file.js";
import { createKoboGetProjectSchemaTool } from "./extras/kobo_get_project_schema.js";
import { createKoboHealthcheckTool } from "./extras/kobo_healthcheck.js";
import { createKoboListSubmissionMediaTool } from "./extras/kobo_list_submission_media.js";
import { createKoboResolveProjectTool } from "./extras/kobo_resolve_project.js";
import { createKoboResolveSubmissionTool } from "./extras/kobo_resolve_submission.js";
import { createKoboSetValidationStatusTool } from "./extras/kobo_set_validation_status.js";
import { createKoboCreateFormFileTool } from "./forms/kobo_create_form_file.js";
import { createKoboCreateFormNlTool } from "./forms/kobo_create_form_nl.js";
import { createKoboDeployFormTool } from "./forms/kobo_deploy_form.js";
import { createKoboDiffFormTool } from "./forms/kobo_diff_form.js";
import { createKoboGetDeploymentTool } from "./forms/kobo_get_deployment.js";
import { createKoboGetFormTool } from "./forms/kobo_get_form.js";
import { createKoboGetLiveLinksTool } from "./forms/kobo_get_live_links.js";
import { createKoboListFieldsTool } from "./forms/kobo_list_fields.js";
import { createKoboRedeployFormTool } from "./forms/kobo_redeploy_form.js";
import { createKoboReplaceFormTool } from "./forms/kobo_replace_form.js";
import { createKoboValidateXlsformTool } from "./forms/kobo_validate_xlsform.js";
import { createKoboGetAccountLogsTool } from "./logs/kobo_get_account_logs.js";
import { createKoboGetProjectActivityTool } from "./logs/kobo_get_project_activity.js";
import { createKoboGetProjectLogsTool } from "./logs/kobo_get_project_logs.js";
import { createKoboCopyTeamTool } from "./permissions/kobo_copy_team.js";
import { createKoboGetEffectivePermissionsTool } from "./permissions/kobo_get_effective_permissions.js";
import { createKoboGrantPermissionTool } from "./permissions/kobo_grant_permission.js";
import { createKoboListPermissionsTool } from "./permissions/kobo_list_permissions.js";
import { createKoboRevokePermissionTool } from "./permissions/kobo_revoke_permission.js";
import { createKoboUpdateSharingSettingsTool } from "./permissions/kobo_update_sharing_settings.js";
import { createKoboArchiveProjectTool } from "./projects/kobo_archive_project.js";
import { createKoboCloneProjectTool } from "./projects/kobo_clone_project.js";
import { createKoboCreateProjectTool } from "./projects/kobo_create_project.js";
import { createKoboGetProjectTool } from "./projects/kobo_get_project.js";
import { createKoboListProjectsTool } from "./projects/kobo_list_projects.js";
import { createKoboTransferOwnershipTool } from "./projects/kobo_transfer_ownership.js";
import { createKoboUpdateProjectTool } from "./projects/kobo_update_project.js";
import { createKoboConnectProjectTool } from "./projects/kobo_connect_project.js";
import { createKoboAnalyzeSubmissionsTool } from "./submissions/kobo_analyze_submissions.js";
import { createKoboBulkCreateTool } from "./submissions/kobo_bulk_create.js";
import { createKoboBulkCleanTool } from "./submissions/kobo_bulk_clean.js";
import { createKoboBulkDeleteTool } from "./submissions/kobo_bulk_delete.js";
import { createKoboBulkEditTool } from "./submissions/kobo_bulk_edit.js";
import { createKoboBulkMapColumnsTool } from "./submissions/kobo_bulk_map_columns.js";
import { createKoboBulkPreviewFileTool } from "./submissions/kobo_bulk_preview_file.js";
import { createKoboBulkResultReportTool } from "./submissions/kobo_bulk_result_report.js";
import { createKoboBulkStandardizeTool } from "./submissions/kobo_bulk_standardize.js";
import { createKoboBulkUpsertTool } from "./submissions/kobo_bulk_upsert.js";
import { createKoboBulkValidateTool } from "./submissions/kobo_bulk_validate.js";
import { createKoboCopyBetweenSubmissionsTool } from "./submissions/kobo_copy_between_submissions.js";
import { createKoboCreateSubmissionTool } from "./submissions/kobo_create_submission.js";
import { createKoboDeleteSubmissionTool } from "./submissions/kobo_delete_submission.js";
import { createKoboDeleteSubmissionsByIdsTool } from "./submissions/kobo_delete_submissions_by_ids.js";
import { createKoboDuplicateSubmissionTool } from "./submissions/kobo_duplicate_submission.js";
import { createKoboCheckRulesTool } from "./quality/kobo_check_rules.js";
import { createKoboNormalizeValuesTool } from "./quality/kobo_normalize_values.js";
import { createKoboChangesFromTableTool } from "./quality/kobo_changes_from_table.js";
import { createKoboApplyChangesTool } from "./submissions/kobo_apply_changes.js";
import { createKoboRestoreFromBackupTool } from "./submissions/kobo_restore_from_backup.js";
import { createKoboEditSubmissionTool } from "./submissions/kobo_edit_submission.js";
import { createKoboGetSubmissionTool } from "./submissions/kobo_get_submission.js";
import { createKoboReviewSubmissionsTool } from "./submissions/kobo_review_submissions.js";
import { createKoboAuditLogTool } from "./analytics/kobo_audit_log.js";
import { createKoboCompareDatasetsTool } from "./analytics/kobo_compare_datasets.js";
import { createKoboIndicatorTool } from "./analytics/kobo_indicator.js";
import { createKoboMonitorProgressTool } from "./analytics/kobo_monitor_progress.js";
import { createKoboExcelUpdateTool } from "./quality/kobo_excel_update.js";
import { createKoboQualityApplyTool } from "./quality/kobo_quality_apply.js";
import { createKoboQualityAuditTool } from "./quality/kobo_quality_audit.js";
import { createKoboDqaTool } from "./submissions/kobo_dqa.js";
import { createKoboSearchSubmissionsTool } from "./submissions/kobo_search_submissions.js";
import { createKoboUpsertSubmissionTool } from "./submissions/kobo_upsert_submission.js";
export function createMealToolRegistry(services) {
    return [
        createKoboListProjectsTool(services),
        createKoboGetProjectTool(services),
        createKoboCreateProjectTool(services),
        createKoboUpdateProjectTool(services),
        createKoboArchiveProjectTool(services),
        createKoboCloneProjectTool(services),
        createKoboTransferOwnershipTool(services),
        createKoboConnectProjectTool(services),
        createKoboResolveProjectTool(services),
        createKoboGetProjectSchemaTool(services),
        createKoboGetFormTool(services),
        createKoboListFieldsTool(services),
        createKoboCreateFormNlTool(services),
        createKoboCreateFormFileTool(services),
        createKoboValidateXlsformTool(services),
        createKoboDiffFormTool(services),
        createKoboReplaceFormTool(services),
        createKoboGetDeploymentTool(services),
        createKoboGetLiveLinksTool(services),
        createKoboDeployFormTool(services),
        createKoboRedeployFormTool(services),
        createKoboListPermissionsTool(services),
        createKoboGetEffectivePermissionsTool(services),
        createKoboGrantPermissionTool(services),
        createKoboRevokePermissionTool(services),
        createKoboCopyTeamTool(services),
        createKoboUpdateSharingSettingsTool(services),
        createKoboCreateSubmissionTool(services),
        createKoboUpsertSubmissionTool(services),
        createKoboSearchSubmissionsTool(services),
        createKoboResolveSubmissionTool(services),
        createKoboGetSubmissionTool(services),
        createKoboAnalyzeSubmissionsTool(services),
        createKoboReviewSubmissionsTool(services),
        createKoboDqaTool(services),
        createKoboQualityAuditTool(services),
        createKoboQualityApplyTool(services),
        createKoboExcelUpdateTool(services),
        createKoboCopyBetweenSubmissionsTool(services),
        createKoboIndicatorTool(services),
        createKoboCompareDatasetsTool(services),
        createKoboMonitorProgressTool(services),
        createKoboAuditLogTool(services),
        createKoboEditSubmissionTool(services),
        createKoboApplyChangesTool(services),
        createKoboCheckRulesTool(services),
        createKoboChangesFromTableTool(services),
        createKoboNormalizeValuesTool(services),
        createKoboRestoreFromBackupTool(services),
        createKoboDuplicateSubmissionTool(services),
        createKoboSetValidationStatusTool(services),
        createKoboBulkEditTool(services),
        createKoboBulkPreviewFileTool(services),
        createKoboBulkMapColumnsTool(services),
        createKoboBulkValidateTool(services),
        createKoboBulkCreateTool(services),
        createKoboBulkUpsertTool(services),
        createKoboBulkStandardizeTool(services),
        createKoboBulkCleanTool(services),
        createKoboBulkResultReportTool(services),
        createKoboListSubmissionMediaTool(services),
        createKoboGetMediaFileTool(services),
        createKoboFetchAttachmentsTool(services),
        createKoboExportDataTool(services),
        createKoboExportRepeatGroupsTool(services),
        createKoboGetSyncUrlTool(services),
        createKoboExportListTool(services),
        createKoboExportGetTool(services),
        createKoboExportDeleteTool(services),
        createKoboDownloadImportTemplateTool(services),
        createKoboGetProjectActivityTool(services),
        createKoboGetProjectLogsTool(services),
        createKoboGetAccountLogsTool(services),
    ];
}
export function createDeleteToolRegistry(services) {
    return [
        createKoboDeleteSubmissionTool(services),
        createKoboBulkDeleteTool(services),
        createKoboDeleteSubmissionsByIdsTool(services),
    ];
}
export function createLegacyToolRegistry(services) {
    return [
        createKoboHealthcheckTool(services),
    ];
}
export function createToolRegistry(services) {
    return [
        ...createMealToolRegistry(services),
        ...(services.config.KOBO_ENABLE_DELETE_TOOLS ? createDeleteToolRegistry(services) : []),
        ...(services.config.KOBO_ENABLE_LEGACY_TOOLS ? createLegacyToolRegistry(services) : []),
    ];
}
//# sourceMappingURL=index.js.map