/**
 * Startup Environment Variable Validator
 * Ensures required secrets and config exist at boot time so the API fails fast
 * with a clear message instead of crashing mid-request or using weak defaults.
 */
export function validateEnv(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!process.env.DATABASE_URL) {
    errors.push('DATABASE_URL is missing.');
  }

  const jwtSecret = process.env.JWT_SECRET || '';
  if (!jwtSecret) {
    errors.push('JWT_SECRET is missing.');
  } else if (jwtSecret.length < 32 || jwtSecret.includes('replace_with')) {
    const msg = 'JWT_SECRET is too weak or still a placeholder (must be >= 32 characters).';
    if (isProd) errors.push(msg);
    else warnings.push(msg);
  }

  const encKey = process.env.ENCRYPTION_KEY || '';
  if (!encKey) {
    const msg = 'ENCRYPTION_KEY is missing (AES-256-GCM will fall back to derived key in dev).';
    if (isProd) errors.push(msg);
    else warnings.push(msg);
  } else if (!/^[0-9a-fA-F]{64}$/.test(encKey)) {
    const msg = 'ENCRYPTION_KEY must be a 64-character hex string (32 bytes for AES-256-GCM).';
    if (isProd) errors.push(msg);
    else warnings.push(msg);
  }

  if (isProd && !(process.env.INTERNAL_API_KEY || process.env.AI_SERVICE_KEY)) {
    warnings.push('INTERNAL_API_KEY / AI_SERVICE_KEY is not set; calls to ai-service will be rejected.');
  }

  if (warnings.length > 0) {
    console.warn('[ENV WARNINGS]\n - ' + warnings.join('\n - '));
  }

  if (errors.length > 0) {
    console.error('[FATAL ENV ERROR] Missing or invalid required environment variables:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
}
