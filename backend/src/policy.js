export function deployment(env) {
  const mode = env.DEPLOYMENT_MODE ?? 'public'
  const anonymous = env.ALLOW_ANONYMOUS_STORAGE ?? 'false'
  if (!['public', 'self-hosted'].includes(mode)) throw new Error('Invalid DEPLOYMENT_MODE')
  if (!['true','false'].includes(anonymous)) throw new Error('Invalid ALLOW_ANONYMOUS_STORAGE')
  return Object.freeze({ mode, allowShared: mode === 'self-hosted' && anonymous === 'true' })
}

// Until an authenticated provider exists, there is no private server scope.
export function storageAccess(policy) {
  return policy.allowShared ? 'shared' : 'denied'
}
