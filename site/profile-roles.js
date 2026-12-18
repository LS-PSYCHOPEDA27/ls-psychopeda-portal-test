const ALLOWED_PROFILE_ROLES = new Set(['candidate', 'admin']);

export function getProfileRoles(profile) {
  const source = Array.isArray(profile?.roles) ? profile.roles : [profile?.role];
  return [...new Set(source.filter(role => ALLOWED_PROFILE_ROLES.has(role)))];
}

export function hasProfileRole(profile, role) {
  return ALLOWED_PROFILE_ROLES.has(role) && getProfileRoles(profile).includes(role);
}
