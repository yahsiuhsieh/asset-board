export function parseMonthKey(value: string | undefined): string | null {
  if (!value || !/^(?!0000)\d{4}-(0[1-9]|1[0-2])(?:-01)?$/.test(value)) return null;
  return value.slice(0, 7);
}

export function getCurrentMonth(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

export function getMonthRange(month: string, bufferDays = 0): { startDate: string; endDate: string } {
  const key = parseMonthKey(month);
  if (!key) throw new Error("Enter a valid month in YYYY-MM format.");

  const start = new Date(`${key}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, bufferDays);
  start.setUTCDate(start.getUTCDate() - bufferDays);

  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}
