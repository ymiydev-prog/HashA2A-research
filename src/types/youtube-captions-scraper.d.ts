declare module 'youtube-captions-scraper' {
  interface SubtitleOptions {
    videoID: string;
    lang?: string;
  }
  interface SubtitleEntry {
    start: number;
    dur: number;
    text: string;
  }
  export function getSubtitles(options: SubtitleOptions): Promise<SubtitleEntry[]>;
}
