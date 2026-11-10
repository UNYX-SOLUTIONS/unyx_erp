export interface PaletteColor {
  name: string;
  hex: string;
}

export interface PaletteGroup {
  name: string;
  colors: PaletteColor[];
}

export const COLOR_PALETTE: PaletteGroup[] = [
  {
    name: 'Neutros',
    colors: [
      { name: 'Blanco', hex: '#FFFFFF' },
      { name: 'Blanco Roto', hex: '#F7F3EA' },
      { name: 'Marfil', hex: '#F4ECD8' },
      { name: 'Crema', hex: '#EFE3CE' },
      { name: 'Perla', hex: '#E8E5DF' },
      { name: 'Gris Claro', hex: '#D6D3D1' },
      { name: 'Gris', hex: '#9CA3AF' },
      { name: 'Gris Oscuro', hex: '#6B7280' },
      { name: 'Grafito', hex: '#374151' },
      { name: 'Negro', hex: '#111827' },
    ],
  },
  {
    name: 'Tierras',
    colors: [
      { name: 'Arena', hex: '#D9C7A7' },
      { name: 'Beige', hex: '#D8C3A5' },
      { name: 'Taupe', hex: '#8B7D6B' },
      { name: 'Camel', hex: '#C19A6B' },
      { name: 'Terracota', hex: '#C26D4B' },
      { name: 'Cobre', hex: '#B87333' },
      { name: 'Mostaza', hex: '#D4A017' },
      { name: 'Rosa Palo', hex: '#D8A7A7' },
      { name: 'Borgoña', hex: '#6E1F2B' },
    ],
  },
  {
    name: 'Maderas',
    colors: [
      { name: 'Natural', hex: '#D2B48C' },
      { name: 'Roble', hex: '#B08968' },
      { name: 'Nogal', hex: '#7B5544' },
      { name: 'Wengue', hex: '#3B2A22' },
      { name: 'Caoba', hex: '#6A2E1F' },
      { name: 'Chocolate', hex: '#4E342E' },
      { name: 'Cognac', hex: '#9A4B2E' },
      { name: 'Marrón', hex: '#6B4F3A' },
    ],
  },
  {
    name: 'Fríos',
    colors: [
      { name: 'Azul Marino', hex: '#1E3A5F' },
      { name: 'Azul Petróleo', hex: '#1F4E5F' },
      { name: 'Azul Acero', hex: '#6B8CAE' },
      { name: 'Celeste', hex: '#A9C7D8' },
      { name: 'Verde Oliva', hex: '#6B7A3A' },
      { name: 'Verde Salvia', hex: '#9CAF88' },
      { name: 'Verde Bosque', hex: '#2F4F3E' },
      { name: 'Plateado', hex: '#C0C0C0' },
      { name: 'Dorado', hex: '#C9A227' },
    ],
  },
];

export const ALL_PALETTE_COLORS: PaletteColor[] = COLOR_PALETTE.flatMap(
  (group) => group.colors
);

function normalizeColorName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function resolveColorHex(label?: string | null): string | null {
  if (!label) {
    return null;
  }
  const normalized = normalizeColorName(label);
  return (
    ALL_PALETTE_COLORS.find(
      (color) => normalizeColorName(color.name) === normalized
    )?.hex ?? null
  );
}
