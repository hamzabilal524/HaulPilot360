export function canViewInvitationTokens(role: unknown): boolean {
  return role === 'OWNER' || role === 'SUPER_ADMIN';
}
