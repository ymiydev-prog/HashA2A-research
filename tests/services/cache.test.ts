import { describe, it, expect, beforeEach } from 'vitest';
import { getCachedSummary, setCachedSummary, invalidateSummaryCache } from '../../src/services/cache.js';

describe('cache', () => {
  beforeEach(() => {
    invalidateSummaryCache('https://example.com/article');
  });

  it('stores and retrieves a cached summary', () => {
    const data = {
      url: 'https://example.com/article',
      title: 'Test Article',
      contentType: 'article',
      summary: {
        summary: 'A test summary',
        key_points: ['Point 1'],
        sentiment: 'neutral' as const,
        reading_time_minutes: 1,
        tl_dr: 'TL;DR',
      },
      createdAt: new Date(),
    };

    setCachedSummary(data.url, data);
    const cached = getCachedSummary(data.url);
    expect(cached?.title).toBe('Test Article');
  });

  it('returns undefined for unknown urls', () => {
    expect(getCachedSummary('https://not-cached.com')).toBeUndefined();
  });
});
