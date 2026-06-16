import NodeCache from 'node-cache';
import { createHash } from 'crypto';
import type { CachedSummary } from '../types/index.js';

const cache = new NodeCache({ stdTTL: 86_400, checkperiod: 3_600 });

function urlToKey(url: string): string {
  const normalized = url.trim().toLowerCase().replace(/\/$/, '');
  return createHash('sha256').update(normalized).digest('hex');
}

export function getCachedSummary(url: string): CachedSummary | undefined {
  return cache.get<CachedSummary>(urlToKey(url));
}

export function setCachedSummary(url: string, data: CachedSummary): void {
  cache.set(urlToKey(url), data);
}

export function invalidateSummaryCache(url: string): void {
  cache.del(urlToKey(url));
}
