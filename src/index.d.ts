// Types for web-sell-builder (the code is plain JS with no build step).

export type Tier = 'simple' | 'medium' | 'wow';
export const ALL_TIERS: Tier[];
export const SCHEMA_VERSION: string;

export interface TemplateManifest {
  id: string;
  name: string;
  description?: string;
  version: string;
  niches: string[];
  defaultColors: { primary: string; accent: string };
  tiers: Partial<Record<Tier, { label: string; sections: string[]; requires: { photos?: number; reviews?: number; services?: number } }>>;
  fields: { required: string[]; recommended: string[]; photoSlots?: string[] };
}

export type MainActionKind = 'call' | 'whatsapp' | 'message' | 'booking' | 'directions' | 'email';

export interface Site {
  schemaVersion: '0.1';
  id: string;
  language?: string;
  business: {
    name: string;
    category: string;
    pitch?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    mapsUrl?: string | null;
    location?: { lat: number; lng: number } | null;
    hours?: { lines: string[]; estimated: boolean } | null;
    rating?: { value: number; count: number } | null;
    socials?: { kind: string; url: string }[];
    bookingLink?: string | null;
  };
  mainAction?: { kind: MainActionKind; label?: string | null; url: string } | null;
  brand?: { logo?: string | null; colors?: { primary: string; accent?: string | null } | null };
  services?: { name: string; price?: string | null; description?: string | null }[];
  reviews?: { firstName?: string; stars: number; text: string; when?: string | null }[];
  photos?: { file: string; slot?: string | null; credit?: string | null; creditUrl?: string | null; widthPx?: number | null; heightPx?: number | null }[];
  preview?: { expiresAt?: string | null; slug?: string | null };
}

export interface TierChecks { noindex: boolean; banner: boolean; missingImages: string[]; leftovers: string[]; ok: boolean }

export interface BuildReport {
  builder: string;
  builderVersion: string;
  schemaVersion: string;
  template: string;
  id: string | null;
  name: string | null;
  slug: string | null;
  /** Same date the banner shows; null = no expiry */
  expiresAt: string | null;
  builtAt: string;
  built: Tier[];
  skipped: { tier: Tier; reason: string }[];
  errors: string[];
  warnings: string[];
  checks: Partial<Record<Tier, TierChecks>>;
}

export function listTemplates(): Promise<TemplateManifest[]>;
export function parseTiers(tiers: string | string[]): Tier[];
export function makeSlug(site: Site, salt?: string): string;
export function validateSite(site: unknown): { errors: string[]; warnings: string[] };
export function build(o: {
  templateId: string;
  tiers: string | string[];
  site: Site;
  assetsDir?: string;
  outDir: string;
  studioName?: string;
}): Promise<BuildReport>;
