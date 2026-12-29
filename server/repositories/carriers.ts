import { queryNeon } from '../postgres.ts';

export interface CarrierRow {
  id: string;
  name: string;
  email: string;
  brand_name: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  subdomain: string;
  custom_domain: string;
  white_label_enabled: number;
  branding_mode: string;
  created_at: string;
  [key: string]: unknown;
}

export async function getCarrierById(carrierId: string): Promise<CarrierRow | null> {
  const rows = await queryNeon<CarrierRow>(
    'SELECT * FROM carriers WHERE id = $1 LIMIT 1',
    [carrierId]
  );
  return rows[0] ?? null;
}

export async function listCarriers(): Promise<CarrierRow[]> {
  return queryNeon<CarrierRow>(
    'SELECT * FROM carriers ORDER BY created_at DESC'
  );
}
