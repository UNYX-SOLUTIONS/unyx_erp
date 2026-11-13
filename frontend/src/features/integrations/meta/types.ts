export type MetaFeedStatusValue = 'active' | 'generating' | 'error';

export interface MetaFeedStatusDto {
  feedUrl: string;
  username: string;
  password: string;
  status: MetaFeedStatusValue;
  stale: boolean;
  lastGeneratedAt: string | null;
  lastDownloadedAt: string | null;
  rows: number;
  skipped: number;
  lastError: string | null;
  cacheTtlSeconds: number;
}

export interface MetaFeedCredentialsDto {
  username: string;
  password: string;
}
