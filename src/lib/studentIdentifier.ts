export function normalizeNumericStudentIdentifier(value: string | null | undefined): string | null {
  const identifier = value?.trim();
  if (!identifier || !/^\d+$/.test(identifier)) return null;
  return identifier.replace(/^0+(?=\d)/, '');
}

export function matchesStudentIdentifier(value: string | null | undefined, query: string): boolean {
  const identifier = value?.trim().toLowerCase();
  const search = query.trim().toLowerCase();
  if (!identifier || !search) return false;
  if (identifier.includes(search)) return true;

  const normalizedIdentifier = normalizeNumericStudentIdentifier(identifier);
  const normalizedSearch = normalizeNumericStudentIdentifier(search);
  return Boolean(normalizedIdentifier && normalizedSearch && normalizedIdentifier.includes(normalizedSearch));
}