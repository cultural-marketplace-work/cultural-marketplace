export function normalizeTutorialLearningOutcomes(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }

  if (typeof value !== 'string' || !value.trim()) return [];

  const raw = value.trim();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    }
    if (typeof parsed === 'string') {
      return parsed.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    }
  } catch {
    return raw.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  }

  return [];
}
