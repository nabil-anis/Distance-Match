export interface ClassVisualStyle {
  stroke: string;
  fill: string;
  bgTint: string;
  textClass: string;
  shape: 'circle' | 'triangle' | 'square' | 'diamond';
  glyph: string;
}

const PALETTE: ClassVisualStyle[] = [
  {
    stroke: '#A54D2C',
    fill: '#C6613F',
    bgTint: 'rgba(198, 97, 63, 0.10)',
    textClass: 'text-[#A54D2C]',
    shape: 'circle',
    glyph: '●',
  },
  {
    stroke: '#3B5A80',
    fill: '#4A6E9B',
    bgTint: 'rgba(74, 110, 155, 0.10)',
    textClass: 'text-[#3B5A80]',
    shape: 'triangle',
    glyph: '▲',
  },
  {
    stroke: '#56713A',
    fill: '#6A8A47',
    bgTint: 'rgba(106, 138, 71, 0.10)',
    textClass: 'text-[#56713A]',
    shape: 'square',
    glyph: '■',
  },
  {
    stroke: '#71497F',
    fill: '#8A5A9E',
    bgTint: 'rgba(138, 90, 158, 0.10)',
    textClass: 'text-[#71497F]',
    shape: 'diamond',
    glyph: '◆',
  },
];

export function getClassStyle(label: string, allLabels: string[]): ClassVisualStyle {
  const idx = Math.max(0, allLabels.indexOf(label));
  return PALETTE[idx % PALETTE.length];
}
