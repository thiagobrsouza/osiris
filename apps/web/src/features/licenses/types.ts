export type LicenseSituation = 'available' | 'expiring' | 'exhausted' | 'expired' | 'archived';

export interface LicenseView {
  id: string;
  name: string;
  serialKey: string | null;
  quantity: number;
  used: number;
  available: number;
  entryDate: string;
  expiryDate: string | null;
  notes: string | null;
  archivedAt: string | null;
  situation: LicenseSituation;
  client: { id: string; name: string };
  model: { id: string; name: string; manufacturer: string };
}

export interface LicenseDetail extends LicenseView {
  assets: Array<{ id: string; code: string; name: string }>;
}

export interface LicensesPage {
  items: LicenseView[];
  page: number;
  pageSize: number;
  total: number;
  totals: {
    seats: number;
    available: number;
    expiringSoon: number;
    counts: Record<LicenseSituation | 'all', number>;
  };
}

export const LICENSES_QUERY_KEY = ['licenses'] as const;
