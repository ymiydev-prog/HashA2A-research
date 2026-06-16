import { getSubtitles } from 'youtube-captions-scraper';
import * as cheerio from 'cheerio';
import pdfParse from 'pdf-parse';
import { execFile } from 'child_process';
import { createReadStream } from 'fs';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import type { ContentData } from '../types/index.js';

interface SubtitleEntry {
  text: string;
}

interface RedditListingChild {
  data?: {
    title?: string;
    selftext?: string;
    body?: string;
    author?: string;
    subreddit?: string;
  };
}

interface RedditResponse {
  [key: number]:
    | {
        data?: {
          children?: RedditListingChild[];
        };
      }
    | undefined;
}

function parseVtt(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const textLines: string[] = [];
  let inHeader = true;

  for (const line of lines) {
    if (inHeader) {
      if (line.startsWith('NOTE') || line.startsWith('Kind:') || line.startsWith('Language:') || line.startsWith('WEBVTT')) continue;
      if (line.includes('-->')) inHeader = false;
      else continue;
    }
    if (line.includes('-->')) continue;
    if (/^\d+$/.test(line)) continue;
    textLines.push(line.replace(/<[^>]+>/g, '').trim());
  }

  return textLines.join(' ').replace(/\s+/g, ' ').trim();
}

function execFilePromise(command: string, args: string[], timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

export class ContentExtractor {
  private readonly openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
  }

  async extract(url: string): Promise<ContentData> {
    if (this.isYouTube(url)) return this.extractYouTube(url);
    if (url.includes('reddit.com')) return this.extractReddit(url);
    if (url.includes('github.com')) return this.extractGitHub(url);
    if (url.endsWith('.pdf')) return this.extractPdf(url);
    return this.extractArticle(url);
  }

  private isYouTube(url: string): boolean {
    return url.includes('youtube.com') || url.includes('youtu.be');
  }

  private parseYouTubeId(url: string): string {
    const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match?.[1] || '';
  }

  private async extractWithYtDlp(videoId: string): Promise<string> {
    const langs = ['es', 'en', 'pt', 'fr', 'de', 'ja', 'ko'];
    const tmpDir = await mkdtemp(join(tmpdir(), 'yt-subs-'));

    try {
      for (const lang of langs) {
        try {
          await execFilePromise(config.tools.ytDlpPath, [
            '--write-auto-sub',
            '--sub-lang', lang,
            '--sub-format', 'vtt',
            '--skip-download',
            '--ignore-no-formats-error',
            '--no-warnings',
            '-o', join(tmpDir, 'sub'),
            `https://www.youtube.com/watch?v=${videoId}`,
          ], 30_000);

          const vttPath = join(tmpDir, `sub.${lang}.vtt`);
          const text = await readFile(vttPath, 'utf-8').catch(() => '');
          if (text) {
            const parsed = parseVtt(text);
            if (parsed.length > 50) return parsed;
          }
        } catch (err) {
          logger.debug({ err, lang, videoId }, 'yt-dlp subtitle attempt failed');
        }
      }
      return '';
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  private async extractWithWhisper(videoId: string): Promise<string> {
    const tmpDir = await mkdtemp(join(tmpdir(), 'yt-wsp-'));
    const basePath = join(tmpDir, 'audio');

    try {
      await execFilePromise(config.tools.ytDlpPath, [
        '-f', 'bestaudio',
        '--extract-audio',
        '--audio-format', 'mp3',
        '--audio-quality', '64K',
        '--no-warnings',
        '-o', basePath,
        `https://www.youtube.com/watch?v=${videoId}`,
      ], 120_000);

      const audioPath = `${basePath}.mp3`;
      let buffer = await readFile(audioPath);

      if (buffer.length > config.tools.whisperMaxAudioBytes) {
        await this.compressAudio(audioPath);
        buffer = await readFile(audioPath);
      }

      const response = await this.openai.audio.transcriptions.create({
        model: 'whisper-1',
        file: createReadStream(audioPath),
      });

      return response.text || '';
    } catch (err) {
      logger.error({ err, videoId }, 'Whisper extraction failed');
      return '';
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  private compressAudio(audioPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const tmpPath = `${audioPath}.tmp.mp3`;
      execFile(config.tools.ffmpegPath, [
        '-i', audioPath,
        '-b:a', '16K',
        '-ar', '16000',
        '-ac', '1',
        '-y',
        tmpPath,
      ], { timeout: 120_000 }, async (err) => {
        if (err) {
          reject(err);
          return;
        }
        try {
          const buffer = await readFile(tmpPath);
          await writeFile(audioPath, buffer);
          await rm(tmpPath);
          resolve();
        } catch (e) {
          reject(e);
        }
      });
    });
  }

  private async extractYouTube(url: string): Promise<ContentData> {
    const videoId = this.parseYouTubeId(url);
    if (!videoId) throw new Error('Invalid YouTube URL');

    let title = `YouTube Video: ${videoId}`;
    let content = '';

    try {
      const htmlRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      const html = await htmlRes.text();
      const $ = cheerio.load(html);
      title = $('title').first().text().replace(' - YouTube', '') || title;
    } catch (err) {
      logger.debug({ err, videoId }, 'Could not fetch YouTube title');
    }

    content = await this.extractWithYtDlp(videoId);

    if (!content) {
      const langs = ['en', 'a.en', 'es', 'a.es', 'pt', 'fr', 'de', 'ja', 'ko'];
      for (const lang of langs) {
        try {
          const transcript = await getSubtitles({ videoID: videoId, lang });
          content = transcript.map((t: SubtitleEntry) => t.text).join(' ');
          if (content.length > 50) break;
        } catch (err) {
          logger.debug({ err, lang, videoId }, 'Caption scraper attempt failed');
        }
      }
    }

    if (!content) {
      try {
        const res = await fetch(`https://youtubetranscript.com/?v=${videoId}`);
        const data = await res.text();
        if (data.includes('<transcript>')) {
          content = data
            .replace('<?xml version="1.0" encoding="utf-8" ?><transcript>', '')
            .replace('</transcript>', '')
            .split('</text>')
            .map((l) => l.replace(/<text[^>]*>/g, '').replace(/&amp;/gi, '&'))
            .join(' ')
            .trim();
        }
      } catch (err) {
        logger.debug({ err, videoId }, 'youtubetranscript.com attempt failed');
      }
    }

    if (!content) {
      try {
        content = await this.extractWithWhisper(videoId);
      } catch (err) {
        logger.error({ err, videoId }, 'Whisper fallback failed');
      }
    }

    if (!content) {
      content = `YouTube video: ${title}.`;
    }

    return {
      type: 'youtube',
      title,
      content: content.slice(0, config.tools.maxContentLength),
      metadata: { videoId, url },
    };
  }

  private async extractReddit(url: string): Promise<ContentData> {
    const jsonUrl = url.replace(/\/?(\?.*)?$/, '.json$1');

    try {
      const resp = await fetch(jsonUrl, { headers: { 'User-Agent': 'ResearchAgent/1.0' } });
      const data = (await resp.json()) as RedditResponse;
      const post = data[0]?.data?.children?.[0]?.data;
      const comments = data[1]?.data?.children
        ?.map((c: RedditListingChild) => c.data?.body)
        .filter((body): body is string => Boolean(body))
        .join('\n\n');
      const content = `${post?.selftext || ''}\n\n${comments?.slice(0, config.tools.maxContentLength) || ''}`;

      return {
        type: 'reddit',
        title: post?.title || 'Reddit Post',
        content: content.slice(0, config.tools.maxContentLength),
        metadata: { url, author: post?.author, subreddit: post?.subreddit },
      };
    } catch (err) {
      logger.debug({ err, url }, 'Reddit JSON extraction failed, falling back to article');
      return this.extractArticle(url);
    }
  }

  private async extractGitHub(url: string): Promise<ContentData> {
    const match = url.match(/github\.com\/([^/]+\/[^/]+)/);
    if (!match) return this.extractArticle(url);

    const repo = match[1];
    const branches = ['master', 'main'];

    for (const branch of branches) {
      try {
        const resp = await fetch(`https://raw.githubusercontent.com/${repo}/${branch}/README.md`);
        if (resp.ok) {
          const content = await resp.text();
          return {
            type: 'github',
            title: `GitHub: ${repo}`,
            content: content.slice(0, config.tools.maxContentLength),
            metadata: { url, repo },
          };
        }
      } catch (err) {
        logger.debug({ err, repo, branch }, 'GitHub README fetch failed');
      }
    }

    return this.extractArticle(url);
  }

  private async extractArticle(url: string): Promise<ContentData> {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ResearchAgent/1.0)' },
    });
    const html = await response.text();
    const $ = cheerio.load(html);

    const title = $('title').text() || $('h1').first().text() || 'Untitled Article';
    $('script, style, nav, header, footer, aside, iframe, .ad, .sidebar').remove();

    const main = $('main, article, .content, .post, #content').first();
    const text = (main.length ? main : $('body')).text().replace(/\s+/g, ' ').trim();

    return {
      type: 'article',
      title: title.trim(),
      content: text.slice(0, config.tools.maxContentLength),
      metadata: { url, wordCount: text.split(/\s+/).length },
    };
  }

  private async extractPdf(url: string): Promise<ContentData> {
    const response = await fetch(url);
    const buffer = Buffer.from(await response.arrayBuffer());
    const data = await pdfParse(buffer);

    return {
      type: 'pdf',
      title: data.info?.Title || 'Untitled PDF',
      content: data.text.slice(0, 32_000),
      metadata: { url, pages: data.numpages },
    };
  }
}
