import type { NextFunction, Request, Response } from 'express';

/**
 * Enforce strict session authentication whenever deployed publicly
 * (BIND_HOST != 127.0.0.1 in production, or REQUIRE_AUTH=true).
 * Local desktop/Electron (127.0.0.1) keeps single-user convenience.
 */
export function isStrictAuthRequired(env = process.env): boolean {
  if (env.REQUIRE_AUTH === 'true') return true;
  if (env.REQUIRE_AUTH === 'false' || env.ALLOW_SINGLE_USER_LOCAL === 'true') return false;
  if (env.VERCEL) return true;
  if (env.NODE_ENV === 'production') {
    const host = (env.BIND_HOST || '0.0.0.0').trim();
    return host !== '127.0.0.1' && host !== 'localhost' && host !== '::1';
  }
  return false;
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  next();
}

export function createRateLimiter(opts: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      'unknown';

    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const prev = (hits.get(ip) || []).filter((t) => t > cutoff);

    if (prev.length >= opts.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((prev[0] + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        retryAfterSeconds: retrySec,
      });
      return;
    }

    prev.push(now);
    hits.set(ip, prev);

    if (hits.size > 2000) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((t) => t <= cutoff)) hits.delete(k);
      }
    }
    next();
  };
}

export function validateBase64ImagePayload(
  rawInput: string,
  maxBytes = 8 * 1024 * 1024
): { ok: true; base64: string; mimeType: string; byteLength: number } | { ok: false; error: string } {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Image data is empty.' };
  }

  const base64 = trimmed.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes > maxBytes) {
    return { ok: false, error: `Image exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.` };
  }

  let buf: Buffer;
  try {
    buf = Buffer.from(base64, 'base64');
  } catch {
    return { ok: false, error: 'Invalid base64 image encoding.' };
  }

  if (buf.length < 12 || buf.length > maxBytes) {
    return { ok: false, error: 'Image size is invalid or exceeds limit.' };
  }

  // Verify magic bytes: PNG, JPEG, GIF, WEBP
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isGif = buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  const isWebp =
    buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';

  if (!isPng && !isJpeg && !isGif && !isWebp) {
    return { ok: false, error: 'Unsupported file format. Only PNG, JPEG, WEBP, or GIF images are allowed.' };
  }

  const mimeType = isPng
    ? 'image/png'
    : isJpeg
      ? 'image/jpeg'
      : isGif
        ? 'image/gif'
        : 'image/webp';

  return { ok: true, base64, mimeType, byteLength: buf.length };
}
