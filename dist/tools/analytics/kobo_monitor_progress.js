import { z } from "zod";
import { analyzeWithAuto } from "../../utils/autoQuality.js";
import { calculateMedian, calculateModifiedZScores } from "../../utils/mathDqa.js";
import { fetchAll, loadSchema, writeReport } from "../../utils/qualityActions.js";
import { FieldResolver, text } from "../../utils/qualityEngine.js";
import { sheetsToBuffer } from "../../utils/qualityWorkbook.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
const inputSchema = z.object({
    projectUid: z.string().optional(),
    groupBy: z
        .array(z.string())
        .optional()
        .describe("Campos para agrupar (quien capturó, territorio...). Si se omite se infiere username/deviceid/_submitted_by"),
    dateField: z.string().optional().describe("Campo de fecha; por defecto la fecha de envío"),
    period: z.enum(["day", "week", "month"]).default("day"),
    from: z.string().optional(),
    to: z.string().optional(),
    target: z.number().positive().optional().describe("Meta total de registros"),
    targetByGroup: z.record(z.string(), z.number()).optional().describe("Meta por grupo (clave = valor del grupo)"),
    includeQuality: z.boolean().default(true).describe("Calcula también la calidad por grupo con el análisis automático"),
    outputPath: z.string().optional(),
});
function bucketOf(iso, period) {
    const day = iso.slice(0, 10);
    if (period === "day")
        return day;
    if (period === "month")
        return day.slice(0, 7);
    const date = new Date(`${day}T00:00:00Z`);
    const weekday = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - weekday);
    return date.toISOString().slice(0, 10);
}
export function createKoboMonitorProgressTool(services) {
    return {
        name: "kobo_monitor_progress",
        description: toolDescription("Monitoreo de levantamiento: avance por día/semana/mes, productividad por grupo o cualquier agrupación, cumplimiento de metas y brechas, ritmo reciente con fecha proyectada de cierre, días sin captura, grupos atípicos y calidad de los datos de cada grupo (porcentaje de registros con alertas). El agrupamiento se infiere si no se indica. Solo lectura; genera Excel.", "Fieldwork monitoring: progress by day/week/month, productivity by enumerator or any grouping, target coverage and gaps, recent pace with projected completion, idle days, atypical groups and per-group data quality. Grouping is inferred when omitted. Read-only; writes Excel."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const all = await fetchAll(services, projectUid);
            const resolver = new FieldResolver(all);
            const schema = await loadSchema(services, projectUid);
            const dateKey = input.dateField ? resolver.resolve(input.dateField) ?? "_submission_time" : "_submission_time";
            const records = all.filter((record) => {
                const when = text(record[dateKey]).slice(0, 10);
                return when && (!input.from || when >= input.from) && (!input.to || when <= input.to);
            });
            if (records.length === 0) {
                return { success: true, message: "No hay registros en el periodo indicado." };
            }
            let groupKeys = (input.groupBy ?? []).map((field) => resolver.resolve(field)).filter((key) => Boolean(key));
            if (groupKeys.length === 0) {
                const preferred = [
                    ...(schema?.fields.filter((f) => ["username", "deviceid"].includes(f.type)).map((f) => f.name) ?? []),
                    "username", "_submitted_by", "deviceid",
                ];
                const found = preferred.find((name) => {
                    const values = new Set(records.map((record) => text(record[name])).filter(Boolean));
                    return values.size >= 2;
                });
                groupKeys = found ? [found] : [];
            }
            const groupOf = (record) => groupKeys.length ? groupKeys.map((key) => text(record[key]) || "(vacío)").join(" | ") : "(todos)";
            const series = new Map();
            const perGroup = new Map();
            const matrix = new Map();
            for (const record of records) {
                const when = text(record[dateKey]);
                const bucket = bucketOf(when, input.period);
                const group = groupOf(record);
                series.set(bucket, (series.get(bucket) ?? 0) + 1);
                const entry = perGroup.get(group) ?? { total: 0, days: new Set(), first: when, last: when };
                entry.total += 1;
                entry.days.add(when.slice(0, 10));
                entry.first = when < entry.first ? when : entry.first;
                entry.last = when > entry.last ? when : entry.last;
                perGroup.set(group, entry);
                const row = matrix.get(group) ?? new Map();
                row.set(bucket, (row.get(bucket) ?? 0) + 1);
                matrix.set(group, row);
            }
            const buckets = [...series.keys()].sort();
            let cumulative = 0;
            const seriesRows = buckets.map((bucket) => {
                cumulative += series.get(bucket);
                return { Periodo: bucket, Registros: series.get(bucket), Acumulado: cumulative, ...(input.target ? { "% de la meta": Number(((cumulative / input.target) * 100).toFixed(1)) } : {}) };
            });
            // Días sin captura dentro del rango (solo para periodo diario)
            const idleDays = [];
            if (input.period === "day") {
                const first = new Date(`${buckets[0]}T00:00:00Z`);
                const last = new Date(`${buckets[buckets.length - 1]}T00:00:00Z`);
                for (let d = new Date(first); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
                    const iso = d.toISOString().slice(0, 10);
                    if (!series.has(iso))
                        idleDays.push(iso);
                }
            }
            // Ritmo reciente y proyección
            const recent = buckets.slice(-7);
            const pace = recent.reduce((sum, bucket) => sum + series.get(bucket), 0) / Math.max(1, recent.length);
            const remaining = input.target ? Math.max(0, input.target - records.length) : undefined;
            const unitDays = input.period === "day" ? 1 : input.period === "week" ? 7 : 30;
            const daysLeft = remaining !== undefined && pace > 0 ? Math.ceil((remaining / pace) * unitDays) : undefined;
            const projected = daysLeft !== undefined ? new Date(Date.now() + daysLeft * 86_400_000).toISOString().slice(0, 10) : undefined;
            // Grupos atípicos por productividad
            const groupEntries = [...perGroup.entries()];
            const totals = groupEntries.map(([, value]) => value.total);
            const outlierGroups = new Set();
            if (groupEntries.length >= 5) {
                const { outliers } = calculateModifiedZScores(totals, 3.5);
                groupEntries.forEach(([group], index) => outliers[index] && outlierGroups.add(group));
            }
            const medianTotal = calculateMedian(totals);
            // Calidad por grupo
            const quality = new Map();
            if (input.includeQuality) {
                const analysis = analyzeWithAuto(records, {}, schema);
                const groupById = new Map(records.map((record) => [String(record._id), groupOf(record)]));
                for (const result of analysis.results) {
                    const group = groupById.get(result.id) ?? "(todos)";
                    const entry = quality.get(group) ?? { flagged: 0, duplicates: 0, total: 0 };
                    entry.total += 1;
                    if (result.bucket !== "aprobar" && result.bucket !== "corregir")
                        entry.flagged += 1;
                    if (result.bucket === "duplicado")
                        entry.duplicates += 1;
                    quality.set(group, entry);
                }
            }
            const groupRows = groupEntries
                .sort((a, b) => b[1].total - a[1].total)
                .map(([group, value]) => {
                const goal = input.targetByGroup?.[group];
                const q = quality.get(group);
                return {
                    Grupo: group,
                    Registros: value.total,
                    "Días activos": value.days.size,
                    "Promedio por día activo": Number((value.total / value.days.size).toFixed(1)),
                    Primero: value.first.slice(0, 10),
                    Último: value.last.slice(0, 10),
                    ...(goal ? { Meta: goal, "% de la meta": Number(((value.total / goal) * 100).toFixed(1)), Brecha: Math.max(0, goal - value.total) } : {}),
                    ...(q ? { "% con alertas": Number(((q.flagged / q.total) * 100).toFixed(1)), Duplicados: q.duplicates } : {}),
                    Atípico: outlierGroups.has(group) ? "sí (productividad)" : "",
                };
            });
            const matrixRows = [...matrix.entries()].map(([group, row]) => ({
                Grupo: group,
                ...Object.fromEntries(buckets.map((bucket) => [bucket, row.get(bucket) ?? 0])),
            }));
            const report = sheetsToBuffer([
                [
                    "Resumen",
                    [
                        { Concepto: "Registros", Valor: records.length },
                        { Concepto: "Agrupado por", Valor: groupKeys.join(" + ") || "(sin agrupación)" },
                        { Concepto: "Grupos", Valor: perGroup.size },
                        { Concepto: "Mediana por grupo", Valor: medianTotal },
                        ...(input.target ? [{ Concepto: "Meta", Valor: input.target }, { Concepto: "Avance", Valor: `${((records.length / input.target) * 100).toFixed(1)}%` }, { Concepto: "Faltan", Valor: remaining ?? 0 }] : []),
                        { Concepto: `Ritmo reciente (por ${input.period})`, Valor: Number(pace.toFixed(1)) },
                        ...(projected ? [{ Concepto: "Cierre proyectado", Valor: projected }] : []),
                        { Concepto: "Días sin captura", Valor: idleDays.length },
                    ],
                ],
                ["Serie", seriesRows],
                ["Por_grupo", groupRows],
                ["Matriz", matrixRows],
                ["Dias_sin_captura", idleDays.map((Dia) => ({ Dia })), ["Dia"]],
            ]);
            const reportPath = await writeReport(services, `monitoreo-${projectUid}-${Date.now()}.xlsx`, report, input.outputPath);
            return {
                success: true,
                data: { total: records.length, groups: groupRows, series: seriesRows, idleDays, pace, projected, reportPath },
                message: [
                    `Monitoreo de ${records.length} registros agrupados por ${groupKeys.join(" + ") || "(sin agrupación)"} (${perGroup.size} grupos).`,
                    input.target ? `Meta ${input.target}: avance ${((records.length / input.target) * 100).toFixed(1)}%, faltan ${remaining}${projected ? `; al ritmo reciente (${pace.toFixed(1)}/${input.period}) cierra ~${projected}` : ""}.` : "",
                    groupRows.slice(0, 5).map((row) => `  ${row.Grupo}: ${row.Registros}${"% con alertas" in row ? ` (${row["% con alertas"]}% con alertas)` : ""}${row.Atípico ? " ⚠" : ""}`).join("\n"),
                    idleDays.length ? `Días sin captura: ${idleDays.length}.` : "",
                    `Excel: ${reportPath}`,
                ].filter(Boolean).join("\n"),
            };
        }),
    };
}
//# sourceMappingURL=kobo_monitor_progress.js.map