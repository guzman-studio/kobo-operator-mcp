function startOfDay(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function endOfDay(date: Date): Date {
  const value = new Date(date);
  value.setHours(23, 59, 59, 999);
  return value;
}

function toIso(date: Date): string {
  return date.toISOString();
}

export interface DateRange {
  gte?: string;
  lte?: string;
}

export function parseRelativeDateRange(
  input: string,
  now = new Date(),
): DateRange | undefined {
  const normalized = input.toLowerCase();
  const today = startOfDay(now);

  if (normalized.includes("ayer")) {
    const day = new Date(today);
    day.setDate(day.getDate() - 1);
    return { gte: toIso(startOfDay(day)), lte: toIso(endOfDay(day)) };
  }

  if (normalized.includes("hoy")) {
    return { gte: toIso(startOfDay(today)), lte: toIso(endOfDay(today)) };
  }

  if (normalized.includes("esta semana")) {
    const start = new Date(today);
    const dayOfWeek = start.getDay();
    start.setDate(start.getDate() - ((dayOfWeek + 6) % 7));
    return { gte: toIso(startOfDay(start)), lte: toIso(endOfDay(now)) };
  }

  if (normalized.includes("mes pasado")) {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { gte: toIso(startOfDay(start)), lte: toIso(endOfDay(end)) };
  }

  if (normalized.includes("este mes")) {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { gte: toIso(startOfDay(start)), lte: toIso(endOfDay(now)) };
  }

  return undefined;
}
