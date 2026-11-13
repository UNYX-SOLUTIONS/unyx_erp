export interface CatalogDto {
  id: number;
  keyword: string | null;
  archivo: string | null;
  driveUrl: string | null;
  paginas: number | null;
  isActive: boolean;
}

export function catalogLabel(catalog: CatalogDto): string {
  return (
    catalog.keyword?.trim() ||
    catalog.archivo?.trim() ||
    `Catálogo #${catalog.id}`
  );
}
