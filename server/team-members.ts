export function isValidTeamMemberStatusPayload(body: unknown): body is { isActive: boolean } {
  return typeof body === 'object' && body !== null && !Array.isArray(body) && 'isActive' in body && typeof (body as { isActive?: unknown }).isActive === 'boolean';
}
