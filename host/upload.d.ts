export interface UploadResult {
  slug: string;
  name: string | null;
  files: number;
  bytes: number;
  expiresAt: string;
  /** tier → public preview link */
  links: Partial<Record<'simple' | 'medium' | 'wow', string>>;
}
export function uploadPreview(o: {
  outDir: string;
  slug: string;
  hostUrl: string;
  token: string;
  domain?: string;
  days?: number;
  concurrency?: number;
}): Promise<UploadResult | null>;
export function previewLink(o: { hostUrl: string; domain?: string; slug: string; tier: string }): string;
