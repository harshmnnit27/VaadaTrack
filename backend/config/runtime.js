function runtime(env) {
  const production = env.NODE_ENV === 'production';
  for (const name of ['JWT_SECRET', 'MONGODB_URI', 'GROQ_API_KEY']) {
    if (!env[name]?.trim()) throw new Error('Missing ' + name);
  }
  if (production && env.JWT_SECRET.trim().length < 32) {
    throw new Error('Set JWT_SECRET to at least 32 random characters');
  }
  const port = Number(env.PORT || 8000);
  const hops = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  if (!Number.isInteger(hops) || hops < 0 || hops > 5) throw new Error('Invalid TRUST_PROXY_HOPS');
  const origins = new Set();
  for (const item of [env.FRONTEND_URL, ...(env.ALLOWED_ORIGINS || '').split(',')]) {
    const value = item?.trim();
    if (!value) continue;
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash || url.hostname.includes('*')) {
      throw new Error('Invalid frontend origin');
    }
    origins.add(url.origin);
  }
  return { production, port, hops, origins };
}

function allowOrigin(config, origin) {
  return !origin || config.origins.has(origin) ||
    (!config.production && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
}

module.exports = { runtime, allowOrigin };
