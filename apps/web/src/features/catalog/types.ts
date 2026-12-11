export interface CatalogItem {
  id: string;
  name: string;
  notes: string | null;
  modelCount: number;
}

export interface CatalogModel {
  id: string;
  name: string;
  notes: string | null;
  manufacturer: { id: string; name: string };
  type: { id: string; name: string };
  assetCount: number;
  licenseCount: number;
}

export type CatalogTab = 'types' | 'manufacturers' | 'models';

export const catalogKey = (tab: CatalogTab) => ['catalog', tab] as const;
