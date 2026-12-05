import { randomUUID } from "node:crypto";
import { writeBackupFile } from "../utils/backups.js";
import { normalizeText, slugifyFieldName } from "../utils/fieldNormalizer.js";
import { ensureBulkWithinLimit } from "../utils/safetyChecks.js";
import { buildDuplicateGroups, mergeSubmissionRecords } from "../utils/submissionReview.js";
import { buildSubmissionQueryObject } from "../utils/submissionQuery.js";
import { applyXmlEdits, buildNewInstanceXml } from "../utils/submissionXml.js";
import { isKoboApiError } from "./client.js";
import { ProjectsApi } from "./projects.api.js";
export const KOBO_VALIDATION_UID = {
    approved: "validation_status_approved",
    not_approved: "validation_status_not_approved",
    rejected: "validation_status_not_approved",
    pending: "validation_status_on_hold",
};
const UID_TO_VALIDATION = {
    validation_status_approved: "approved",
    validation_status_on_hold: "pending",
    validation_status_not_approved: "not_approved",
};
function chunk(items, size) {
    const out = [];
    for (let index = 0; index < items.length; index += size) {
        out.push(items.slice(index, index + size));
    }
    return out;
}
function errorText(error) {
    if (error && typeof error === "object" && "userMessage" in error) {
        return String(error.userMessage);
    }
    return error instanceof Error ? error.message : "error desconocido";
}
function escapeXml(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
function extractOwnerUsername(project) {
    if (typeof project.owner__username === "string" && project.owner__username.trim()) {
        return project.owner__username.trim();
    }
    if (typeof project.owner === "string") {
        const match = project.owner.match(/\/users\/([^/]+)\/?$/u);
        if (match?.[1]) {
            return match[1];
        }
    }
    if (typeof project.owner === "string" && project.owner.trim()) {
        return project.owner.trim();
    }
    return undefined;
}
function inferOpenRosaOrigin(project, apiBaseUrl) {
    const downloadLink = Object.values(project.deployment__data_download_links ?? {}).find((value) => typeof value === "string" && /^https?:\/\//u.test(value));
    if (downloadLink) {
        return new URL(downloadLink).origin;
    }
    const url = new URL(apiBaseUrl);
    if (url.hostname.startsWith("kf.")) {
        url.hostname = `kc.${url.hostname.slice(3)}`;
    }
    return url.origin;
}
function inferQuestionLabel(row) {
    const rawLabel = row.label;
    if (typeof rawLabel === "string") {
        return rawLabel;
    }
    if (Array.isArray(rawLabel) && typeof rawLabel[0] === "string") {
        return rawLabel[0];
    }
    return undefined;
}
function buildSubmissionTree(surveyRows) {
    const rootNode = { children: [] };
    const root = [rootNode];
    for (const row of surveyRows) {
        const type = String(row.type ?? "");
        const name = String(row.name ?? "").trim();
        if (type.startsWith("begin_group")) {
            const groupNode = {
                kind: "group",
                name,
                children: [],
            };
            root[root.length - 1].children.push(groupNode);
            root.push(groupNode);
            continue;
        }
        if (type.startsWith("end_group")) {
            if (root.length > 1) {
                root.pop();
            }
            continue;
        }
        if (type.startsWith("begin_repeat")) {
            const repeatNode = {
                kind: "repeat",
                name,
                children: [],
            };
            root[root.length - 1].children.push(repeatNode);
            root.push(repeatNode);
            continue;
        }
        if (type.startsWith("end_repeat")) {
            if (root.length > 1) {
                root.pop();
            }
            continue;
        }
        if (!name) {
            continue;
        }
        const rowWithXpath = row;
        const xpath = typeof rowWithXpath.$xpath === "string" && rowWithXpath.$xpath
            ? String(rowWithXpath.$xpath)
            : name;
        root[root.length - 1].children.push({
            kind: "field",
            name,
            path: xpath.split("/").filter(Boolean),
            type,
            required: Boolean(row.required),
            label: inferQuestionLabel(row),
        });
    }
    return rootNode.children;
}
function normalizeFieldValue(type, value) {
    if (value == null) {
        return "";
    }
    if (Array.isArray(value)) {
        return value.map((item) => normalizeFieldValue(type, item)).join(" ");
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (typeof value === "boolean") {
        return value ? "true" : "false";
    }
    if (typeof value === "number") {
        return String(value);
    }
    if (typeof value === "string") {
        if (type === "date") {
            return value.slice(0, 10);
        }
        return value;
    }
    return JSON.stringify(value);
}
export class SubmissionsApi {
    client;
    fetchImpl;
    projectsApi;
    constructor(client, projectsApi, fetchImpl = fetch) {
        this.client = client;
        this.fetchImpl = fetchImpl;
        this.projectsApi = projectsApi ?? new ProjectsApi(client);
    }
    async listSubmissions(projectUid, params = {}) {
        const query = buildSubmissionQueryObject(params, { includeValidationStatus: true });
        return this.client.get(`/api/v2/assets/${projectUid}/data/`, {
            ...(query ? { query: JSON.stringify(query) } : {}),
            ...(params.limit ? { limit: params.limit } : {}),
            ...(typeof params.offset === "number" ? { start: params.offset } : {}),
            ...(params.fields ? { fields: JSON.stringify(params.fields) } : {}),
        });
    }
    async listAllSubmissions(projectUid, params = {}) {
        const query = buildSubmissionQueryObject(params, { includeValidationStatus: true });
        return this.client.getAllPages(`/api/v2/assets/${projectUid}/data/`, {
            limit: params.limit ?? 1000,
            ...(query ? { query: JSON.stringify(query) } : {}),
            ...(params.fields ? { fields: JSON.stringify(params.fields) } : {}),
        });
    }
    async getSubmission(projectUid, submissionId, options = {}) {
        return this.client.get(`/api/v2/assets/${projectUid}/data/${submissionId}/`, undefined, options.skipCache ? { skipCache: true } : {});
    }
    async createSubmission(projectUid, record) {
        try {
            return await this.client.post(`/api/v2/assets/${projectUid}/data/`, record, {
                skipCache: true,
            });
        }
        catch (error) {
            if (!this.shouldFallbackToOpenRosa(error)) {
                throw error;
            }
        }
        return this.createSubmissionViaOpenRosa(projectUid, record);
    }
    /**
     * Crea un envío nuevo reenviando una instancia XML por OpenRosa SIN exigir los campos obligatorios.
     * `record`: ruta completa del campo (p. ej. "g_ident/idficha") → valor. Solo para registros que se
     * levantaron en papel y no tienen todas las respuestas; el llamador debe marcarlos como incompletos.
     */
    async createIncompleteViaXml(projectUid, record) {
        const project = await this.projectsApi.getProject(projectUid);
        if (project.has_deployment === false && project.deployment__active === false) {
            throw new Error("El formulario aún no está desplegado. Debes desplegarlo antes de crear registros.");
        }
        const formhubUuid = String(project.deployment__uuid ?? "");
        if (!formhubUuid) {
            throw new Error("No pude leer el UUID del despliegue (deployment__uuid) del formulario.");
        }
        const instanceUuid = randomUUID();
        const xml = buildNewInstanceXml({
            rootName: projectUid,
            formId: projectUid,
            version: String(project.deployed_version_id ?? project.version_id ?? ""),
            formhubUuid,
            instanceId: `uuid:${instanceUuid}`,
            values: Object.fromEntries(Object.entries(record).map(([key, value]) => [key, String(value ?? "")])),
        });
        await this.submitEditedInstance(projectUid, xml, []);
        const submission = await this.waitForCreatedSubmission(projectUid, instanceUuid);
        return { submission, instanceId: `uuid:${instanceUuid}`, xml };
    }
    /** Marca de tiempo hasta la cual el PATCH de datos se considera averiado para un proyecto. */
    patchBrokenUntil = new Map();
    /** Carpeta de respaldos configurada (KOBO_BACKUP_DIR). */
    getBackupDir() {
        return this.client.getBackupDir();
    }
    mustUseOpenRosa(projectUid) {
        const route = this.client.getWriteRoute();
        if (route === "openrosa") {
            return true;
        }
        if (route === "patch") {
            return false;
        }
        return (this.patchBrokenUntil.get(projectUid) ?? 0) > Date.now();
    }
    /** Errores del servidor que justifican reintentar la escritura por OpenRosa. */
    canFallbackWrite(projectUid, error) {
        if (this.client.getWriteRoute() === "patch") {
            return false;
        }
        if (!isKoboApiError(error) || !(error.status >= 500 || [404, 405].includes(error.status))) {
            return false;
        }
        // Circuito abierto 10 min: las siguientes escrituras van directo por OpenRosa.
        this.patchBrokenUntil.set(projectUid, Date.now() + 10 * 60_000);
        return true;
    }
    /**
     * Escribe campos de un envío reenviando su instancia por OpenRosa (el mecanismo de Enketo): conserva el
     * `_id`, acepta rutas con posición de repetición (`grupo/rep[2]/campo`), respalda el XML anterior y
     * restaura el estado de validación. Los campos `calculate` NO se recalculan (ver utils/calculations).
     */
    async editViaOpenRosa(projectUid, submissionId, changes, options = {}) {
        const before = (await this.getSubmission(projectUid, submissionId, { skipCache: true }));
        const xml = await this.getSubmissionXml(projectUid, submissionId);
        const values = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, String(value ?? "")]));
        const instanceId = `uuid:${randomUUID()}`;
        const edited = applyXmlEdits(xml, values, instanceId);
        if (edited.missing.length > 0) {
            throw new Error(`No se pudo editar la instancia XML; faltan o son ambiguos: ${edited.missing.join(", ")}`);
        }
        let backupPath;
        if (options.backup !== false) {
            backupPath = await writeBackupFile(this.client.getBackupDir(), `respaldo-antes-editar-${submissionId}-${Date.now()}.xml`, xml);
        }
        await this.submitEditedInstance(projectUid, edited.xml, options.files ?? []);
        let restoredStatus;
        const previous = before._validation_status?.uid ? UID_TO_VALIDATION[before._validation_status.uid] : undefined;
        if (previous && options.preserveValidation !== false) {
            await this.setValidationStatus(projectUid, submissionId, previous);
            restoredStatus = previous;
        }
        const submission = await this.getSubmission(projectUid, submissionId, { skipCache: true });
        return { submission, backupPath, restoredStatus, instanceId };
    }
    /**
     * Edita campos de un envío. Con KOBO_WRITE_ROUTE=auto prueba el PATCH de la API y, si Kobo responde con
     * error de servidor, usa OpenRosa (y lo recuerda 10 minutos para no repetir el intento fallido).
     */
    async editSubmission(projectUid, submissionId, changes) {
        if (!this.mustUseOpenRosa(projectUid)) {
            try {
                return await this.client.patch(`/api/v2/assets/${projectUid}/data/${submissionId}/`, changes);
            }
            catch (error) {
                if (!this.canFallbackWrite(projectUid, error)) {
                    throw error;
                }
            }
        }
        return (await this.editViaOpenRosa(projectUid, submissionId, changes)).submission;
    }
    async deleteSubmission(projectUid, submissionId) {
        await this.client.delete(`/api/v2/assets/${projectUid}/data/${submissionId}/`);
    }
    async duplicateSubmission(projectUid, submissionId, overrides = {}) {
        const original = await this.getSubmission(projectUid, submissionId);
        const clonedRecord = Object.fromEntries(Object.entries(original).filter(([key]) => !key.startsWith("_")));
        return this.createSubmission(projectUid, {
            ...clonedRecord,
            ...overrides,
        });
    }
    async upsertSubmission(projectUid, record, matchBy) {
        const filters = this.buildMatchFilters(record, matchBy);
        const matches = await this.listSubmissions(projectUid, {
            filters,
            limit: 5,
        });
        if (matches.count === 0) {
            const created = await this.createSubmission(projectUid, record);
            return {
                mode: "created",
                matchedBy: matchBy,
                matchedCount: 0,
                submission: created,
            };
        }
        if (matches.count === 1 && matches.results[0]) {
            const updated = await this.editSubmission(projectUid, String(matches.results[0]._id), record);
            return {
                mode: "updated",
                matchedBy: matchBy,
                matchedCount: 1,
                matchedSubmissionId: String(matches.results[0]._id),
                submission: updated,
            };
        }
        return {
            mode: "ambiguous",
            matchedBy: matchBy,
            matchedCount: matches.count,
            candidates: matches.results,
        };
    }
    async bulkEdit(projectUid, filter, changes) {
        const results = await this.listAllSubmissions(projectUid, { filters: filter });
        const outcome = await this.bulkPatchData(projectUid, results.map((submission) => String(submission._id)), changes);
        return {
            updated: outcome.succeeded.length,
            failed: outcome.failed.length,
            failures: outcome.failed.map((failure) => `No se pudo actualizar el registro ${failure.id}: ${failure.error}`),
        };
    }
    async bulkDelete(projectUid, filter) {
        const { results } = await this.listSubmissions(projectUid, {
            filters: filter,
            limit: 500,
        });
        ensureBulkWithinLimit(results.length);
        let deleted = 0;
        let failed = 0;
        const failures = [];
        for (const submission of results) {
            try {
                await this.deleteSubmission(projectUid, String(submission._id));
                deleted += 1;
            }
            catch (error) {
                failed += 1;
                failures.push(`No se pudo eliminar el registro ${submission._id}: ${error instanceof Error ? error.message : "error desconocido"}`);
            }
        }
        return { deleted, failed, failures };
    }
    async bulkCreate(projectUid, records) {
        ensureBulkWithinLimit(records.length);
        let created = 0;
        let failed = 0;
        const failures = [];
        const results = [];
        for (const [index, record] of records.entries()) {
            try {
                const result = await this.createSubmission(projectUid, record);
                created += 1;
                results.push(result);
            }
            catch (error) {
                failed += 1;
                failures.push(`Fila ${index + 2}: ${error instanceof Error ? error.message : "error desconocido"}`);
            }
        }
        return { created, failed, failures, results };
    }
    async bulkUpsert(projectUid, records, matchBy) {
        ensureBulkWithinLimit(records.length);
        let created = 0;
        let updated = 0;
        let ambiguous = 0;
        let failed = 0;
        const failures = [];
        const results = [];
        for (const [index, record] of records.entries()) {
            try {
                const result = await this.upsertSubmission(projectUid, record, matchBy);
                results.push(result);
                if (result.mode === "created") {
                    created += 1;
                    continue;
                }
                if (result.mode === "updated") {
                    updated += 1;
                    continue;
                }
                ambiguous += 1;
                failures.push(`Fila ${index + 2}: encontré ${result.matchedCount} coincidencias para ${matchBy.join(", ")}.`);
            }
            catch (error) {
                failed += 1;
                failures.push(`Fila ${index + 2}: ${error instanceof Error ? error.message : "error desconocido"}`);
            }
        }
        return { created, updated, ambiguous, failed, failures, results };
    }
    async detectDuplicateGroups(projectUid, params, matchBy) {
        const submissions = await this.listAllSubmissions(projectUid, params);
        return buildDuplicateGroups(submissions, matchBy);
    }
    async mergeDuplicateSubmissions(projectUid, primarySubmissionId, secondarySubmissionIds, strategy) {
        const primaryBefore = await this.getSubmission(projectUid, primarySubmissionId);
        const deletedSubmissions = await Promise.all(secondarySubmissionIds.map((submissionId) => this.getSubmission(projectUid, submissionId)));
        const patch = mergeSubmissionRecords(primaryBefore, deletedSubmissions, strategy);
        const primaryAfter = Object.keys(patch).length > 0
            ? await this.editSubmission(projectUid, primarySubmissionId, patch)
            : primaryBefore;
        for (const duplicate of deletedSubmissions) {
            await this.deleteSubmission(projectUid, String(duplicate._id));
        }
        return {
            primaryBefore,
            primaryAfter,
            deletedSubmissions,
            appliedChanges: patch,
        };
    }
    async setValidationStatus(projectUid, submissionId, status) {
        return this.client.patch(`/api/v2/assets/${projectUid}/data/${submissionId}/validation_status/`, {
            "validation_status.uid": KOBO_VALIDATION_UID[status],
        });
    }
    /**
     * Cambia el estado de validación de miles de registros con llamadas masivas
     * (`data/validation_statuses/`). Si un lote falla, reintenta uno a uno para aislar el error.
     */
    async bulkSetValidationStatus(projectUid, submissionIds, status, chunkSize = 500) {
        const result = { succeeded: [], failed: [] };
        const path = `/api/v2/assets/${projectUid}/data/validation_statuses/`;
        for (const ids of chunk(submissionIds, chunkSize)) {
            try {
                await this.client.patch(path, {
                    payload: {
                        submission_ids: ids.map((id) => Number(id)),
                        "validation_status.uid": KOBO_VALIDATION_UID[status],
                    },
                });
                result.succeeded.push(...ids);
            }
            catch (batchError) {
                for (const id of ids) {
                    try {
                        await this.setValidationStatus(projectUid, id, status);
                        result.succeeded.push(id);
                    }
                    catch (error) {
                        result.failed.push({ id, error: errorText(error) || errorText(batchError) });
                    }
                }
            }
        }
        return result;
    }
    /**
     * Aplica el mismo parche a muchos registros con `data/bulk/`. Para parches distintos por
     * registro, el llamador agrupa antes por contenido idéntico.
     */
    async bulkPatchData(projectUid, submissionIds, data, chunkSize = 200) {
        const result = { succeeded: [], failed: [] };
        const path = `/api/v2/assets/${projectUid}/data/bulk/`;
        // Escribe uno a uno por OpenRosa (cuando el PATCH masivo falla en el servidor o está configurado así).
        const viaOpenRosa = async (ids) => {
            const out = { succeeded: [], failed: [] };
            for (const id of ids) {
                try {
                    await this.editViaOpenRosa(projectUid, id, data);
                    out.succeeded.push(id);
                }
                catch (error) {
                    out.failed.push({ id, error: errorText(error) });
                }
            }
            return out;
        };
        if (this.mustUseOpenRosa(projectUid)) {
            return viaOpenRosa(submissionIds);
        }
        const patchIds = async (ids) => this.client.patch(path, { payload: { submission_ids: ids.map((id) => Number(id)), data } });
        const send = async (ids) => {
            const response = await patchIds(ids);
            const hasFailure = (response?.results ?? []).some((item) => typeof item.status_code === "number" && item.status_code >= 400);
            if (!hasFailure) {
                return { succeeded: ids, failed: [] };
            }
            // Kobo no devuelve el _id por resultado: ante fallos parciales se reintenta uno a uno.
            const partial = { succeeded: [], failed: [] };
            for (const id of ids) {
                try {
                    const single = await patchIds([id]);
                    const bad = (single?.results ?? []).find((item) => (item.status_code ?? 200) >= 400);
                    if (bad) {
                        partial.failed.push({ id, error: bad.message ?? `HTTP ${bad.status_code}` });
                    }
                    else {
                        partial.succeeded.push(id);
                    }
                }
                catch (error) {
                    if (this.canFallbackWrite(projectUid, error)) {
                        const single = await viaOpenRosa([id]);
                        partial.succeeded.push(...single.succeeded);
                        partial.failed.push(...single.failed);
                    }
                    else {
                        partial.failed.push({ id, error: errorText(error) });
                    }
                }
            }
            return partial;
        };
        for (const ids of chunk(submissionIds, chunkSize)) {
            try {
                const partial = await send(ids);
                result.succeeded.push(...partial.succeeded);
                result.failed.push(...partial.failed);
            }
            catch (error) {
                if (this.canFallbackWrite(projectUid, error)) {
                    const fallback = await viaOpenRosa(ids);
                    result.succeeded.push(...fallback.succeeded);
                    result.failed.push(...fallback.failed);
                }
                else {
                    for (const id of ids) {
                        result.failed.push({ id, error: errorText(error) });
                    }
                }
            }
        }
        return result;
    }
    /** Instancia XML original del envío (la que se reenvía al editar con adjuntos). */
    async getSubmissionXml(projectUid, submissionId) {
        const buffer = await this.client.getBinary(`/api/v2/assets/${projectUid}/data/${submissionId}/?format=xml`, 
        // Kobo responde 406 si se pide XML con el Accept: application/json por defecto.
        { Accept: "application/xml" });
        return buffer.toString("utf8");
    }
    async downloadFile(url) {
        return this.client.getBinary(url);
    }
    /**
     * Reenvía la instancia editada por OpenRosa (con `deprecatedID`) y los archivos nuevos. Es el mismo
     * mecanismo que usa Enketo al editar: conserva el `_id` y añade los adjuntos al envío.
     */
    async submitEditedInstance(projectUid, xml, files) {
        const project = await this.projectsApi.getProject(projectUid);
        const username = extractOwnerUsername(project);
        const origin = inferOpenRosaOrigin(project, this.client.resolveUrl("/"));
        const urls = [`${origin}/submission`, ...(username ? [`${origin}/${username}/submission`] : [])];
        let lastError = "";
        for (const url of urls) {
            const form = new FormData();
            form.set("xml_submission_file", new Blob([xml], { type: "text/xml" }), "submission.xml");
            for (const file of files) {
                form.set(file.name, new Blob([new Uint8Array(file.data)], { type: file.mimeType }), file.name);
            }
            const response = await this.fetchImpl(url, {
                method: "POST",
                headers: { Authorization: `Token ${this.client.getToken()}`, "X-OpenRosa-Version": "1.0" },
                body: form,
                signal: AbortSignal.timeout(this.client.getRequestTimeoutMs() * 3),
            });
            if (response.ok) {
                // Este envío no pasa por el cliente HTTP: sin esto las lecturas siguientes devolverían datos viejos.
                this.client.invalidateProjectCache(projectUid);
                return;
            }
            const details = await response.text();
            lastError = `OpenRosa devolvió ${response.status}${details ? `: ${details.slice(0, 300)}` : ""}`;
            if (response.status !== 404) {
                break;
            }
        }
        throw new Error(lastError);
    }
    async bulkDeleteByIds(projectUid, submissionIds, chunkSize = 200) {
        const result = { succeeded: [], failed: [] };
        const path = `/api/v2/assets/${projectUid}/data/bulk/`;
        for (const ids of chunk(submissionIds, chunkSize)) {
            try {
                await this.client.delete(path, {
                    data: { payload: { submission_ids: ids.map((id) => Number(id)) } },
                });
                result.succeeded.push(...ids);
            }
            catch (batchError) {
                for (const id of ids) {
                    try {
                        await this.deleteSubmission(projectUid, id);
                        result.succeeded.push(id);
                    }
                    catch (error) {
                        result.failed.push({ id, error: errorText(error) || errorText(batchError) });
                    }
                }
            }
        }
        return result;
    }
    shouldFallbackToOpenRosa(error) {
        return isKoboApiError(error) && [404, 405].includes(error.status);
    }
    buildMatchFilters(record, matchBy) {
        const filters = {};
        for (const field of matchBy) {
            const value = record[field];
            if (value == null || value === "") {
                throw new Error(`El campo '${field}' es obligatorio para hacer upsert.`);
            }
            filters[field] = value;
        }
        return filters;
    }
    async createSubmissionViaOpenRosa(projectUid, record) {
        const project = await this.projectsApi.getProject(projectUid);
        const username = extractOwnerUsername(project);
        if (project.has_deployment === false && project.deployment__active === false) {
            throw new Error("El formulario aún no está desplegado. Debes desplegarlo antes de crear registros.");
        }
        const { formId, instanceUuid, canonicalRecord } = this.buildOpenRosaSubmission(project, record);
        const openRosaOrigin = inferOpenRosaOrigin(project, this.client.resolveUrl("/"));
        const submissionUrls = [
            `${openRosaOrigin}/submission`,
            ...(username ? [`${openRosaOrigin}/${username}/submission`] : []),
        ];
        const submissionPayload = {
            id: formId,
            submission: {
                ...canonicalRecord,
                meta: {
                    ...(typeof canonicalRecord.meta === "object" && canonicalRecord.meta !== null
                        ? canonicalRecord.meta
                        : {}),
                    instanceID: `uuid:${instanceUuid}`,
                },
            },
        };
        let lastError;
        for (const submissionUrl of submissionUrls) {
            const response = await this.fetchImpl(submissionUrl, {
                method: "POST",
                headers: {
                    Authorization: `Token ${this.client.getToken()}`,
                    Accept: "application/json,text/xml,application/xml,text/plain",
                    "Content-Type": "application/json",
                    "X-OpenRosa-Version": "1.0",
                },
                body: JSON.stringify(submissionPayload),
                signal: AbortSignal.timeout(this.client.getRequestTimeoutMs()),
            });
            if (response.ok) {
                lastError = undefined;
                break;
            }
            const details = await response.text();
            lastError = details
                ? `OpenRosa devolvió ${response.status}: ${details}`
                : `OpenRosa devolvió ${response.status}.`;
            if (response.status !== 404) {
                break;
            }
        }
        if (lastError) {
            throw new Error(lastError);
        }
        const created = await this.waitForCreatedSubmission(projectUid, instanceUuid);
        if (created) {
            return created;
        }
        return {
            _uuid: instanceUuid,
            ...canonicalRecord,
        };
    }
    buildOpenRosaSubmission(project, inputRecord) {
        const surveyRows = Array.isArray(project.content?.survey)
            ? project.content.survey
            : [];
        const fieldDefinitions = surveyRows.filter((row) => typeof row.name === "string" &&
            row.name.trim() &&
            !String(row.type ?? "").startsWith("begin_") &&
            !String(row.type ?? "").startsWith("end_"));
        const aliases = new Map();
        for (const row of fieldDefinitions) {
            const name = String(row.name ?? "").trim();
            if (!name) {
                continue;
            }
            aliases.set(name, name);
            aliases.set(normalizeText(name), name);
            const label = inferQuestionLabel(row);
            if (label) {
                aliases.set(label, name);
                aliases.set(normalizeText(label), name);
                aliases.set(slugifyFieldName(label), name);
            }
        }
        const canonicalRecord = {};
        for (const [rawKey, value] of Object.entries(inputRecord)) {
            const direct = aliases.get(rawKey) ?? aliases.get(normalizeText(rawKey));
            canonicalRecord[direct ?? rawKey] = value;
        }
        const missingRequired = fieldDefinitions
            .filter((row) => Boolean(row.required))
            .filter((row) => canonicalRecord[String(row.name ?? "").trim()] == null)
            .map((row) => inferQuestionLabel(row) ?? String(row.name ?? "").trim());
        if (missingRequired.length > 0) {
            throw new Error(`Faltan campos obligatorios para crear el registro: ${missingRequired.join(", ")}.`);
        }
        const instanceUuid = randomUUID();
        const formId = project.uid;
        return {
            formId,
            instanceUuid,
            canonicalRecord,
        };
    }
    renderSubmissionTree(nodes, flatRecord, scopedRecord, indentLevel = 1) {
        const indent = "  ".repeat(indentLevel);
        return nodes
            .map((node) => {
            if (node.kind === "field") {
                const value = this.resolveFieldValue(node, flatRecord, scopedRecord);
                return `${indent}<${node.name}>${escapeXml(normalizeFieldValue(node.type, value))}</${node.name}>`;
            }
            if (node.kind === "group") {
                const nextScope = typeof scopedRecord[node.name] === "object" &&
                    scopedRecord[node.name] !== null &&
                    !Array.isArray(scopedRecord[node.name])
                    ? scopedRecord[node.name]
                    : scopedRecord;
                const children = this.renderSubmissionTree(node.children, flatRecord, nextScope, indentLevel + 1);
                return `${indent}<${node.name}>\n${children}\n${indent}</${node.name}>`;
            }
            const rows = Array.isArray(scopedRecord[node.name])
                ? scopedRecord[node.name]
                : [];
            return rows
                .map((row) => {
                const children = this.renderSubmissionTree(node.children, flatRecord, row, indentLevel + 1);
                return `${indent}<${node.name}>\n${children}\n${indent}</${node.name}>`;
            })
                .join("\n");
        })
            .filter(Boolean)
            .join("\n");
    }
    resolveFieldValue(node, flatRecord, scopedRecord) {
        const scopedValue = scopedRecord[node.name];
        if (scopedValue != null) {
            return scopedValue;
        }
        const flatValue = flatRecord[node.name];
        if (flatValue != null) {
            return flatValue;
        }
        const pathValue = node.path.reduce((current, segment) => {
            if (current && typeof current === "object" && !Array.isArray(current)) {
                return current[segment];
            }
            return undefined;
        }, flatRecord);
        return pathValue ?? "";
    }
    async waitForCreatedSubmission(projectUid, instanceUuid, attempts = 6) {
        for (let attempt = 0; attempt < attempts; attempt += 1) {
            for (const candidate of [instanceUuid, `uuid:${instanceUuid}`]) {
                const response = await this.listSubmissions(projectUid, {
                    filters: { _uuid: candidate },
                    limit: 1,
                });
                if (response.results[0]) {
                    return response.results[0];
                }
            }
            await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        }
        return undefined;
    }
}
//# sourceMappingURL=submissions.api.js.map