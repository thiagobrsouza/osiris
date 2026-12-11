export type AssetStatus = 'IN_OPERATION' | 'MAINTENANCE';
export type AssetSituation = 'valid' | 'expiring' | 'expired' | 'archived';

export interface AssetView {
  id: string;
  number: number;
  code: string;
  name: string;
  serial: string | null;
  status: AssetStatus;
  entryDate: string;
  expiryDate: string | null;
  notes: string | null;
  archivedAt: string | null;
  situation: AssetSituation;
  client: { id: string; name: string };
  model: { id: string; name: string; manufacturer: string; type: string };
  owner: { id: string; name: string } | null;
  licenseCount: number;
}

export interface AssetDetail extends AssetView {
  licenses: Array<{
    id: string;
    name: string;
    serialKey: string | null;
    expiryDate: string | null;
  }>;
}

export interface AssetsPage {
  items: AssetView[];
  page: number;
  pageSize: number;
  total: number;
  totals: Record<AssetSituation | 'active', number>;
}

export const ASSETS_QUERY_KEY = ['assets'] as const;
export const ASSET_STATUSES: readonly AssetStatus[] = ['IN_OPERATION', 'MAINTENANCE'];

/** "2026-12-11" → "11/12/2026" (data de calendário, sem fuso). */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
