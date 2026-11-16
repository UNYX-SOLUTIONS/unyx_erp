export interface CatalogDto {
  id: number;
  keyword: string | null;
  archivo: string | null;
  vigenciaDocumento?: string | null;
  driveUrl: string | null;
  paginas: number | null;
  aprobado?: string | null;
  observaciones?: string | null;
  estado?: { id: number; estado: string } | null;
  isActive: boolean;
}

export interface CatalogCreatePayload extends CatalogUpdatePayload {
  keyword: string;
}

export interface CatalogUpdatePayload {
  keyword?: string | null;
  driveUrl?: string | null;
  archivo?: string | null;
  paginas?: number | null;
  observaciones?: string | null;
  isActive?: boolean;
}

export function catalogLabel(catalog: CatalogDto): string {
  return (
    catalog.keyword?.trim() ||
    catalog.archivo?.trim() ||
    `Catálogo #${catalog.id}`
  );
}
