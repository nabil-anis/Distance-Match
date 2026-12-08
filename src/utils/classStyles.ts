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
    stroke: '#1A3159',
    fill: '#2C4C80',
    bgTint: 'rgba(44, 76, 128, 0.10)',
    textClass: 'text-[#1A3159]',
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
    stroke: '#4C367C',
    fill: '#6B4EA8',
    bgTint: 'rgba(107, 78, 168, 0.10)',
    textClass: 'text-[#4C367C]',
    shape: 'diamond',
    glyph: '◆',
  },
  {
    stroke: '#144A47',
    fill: '#1F6F6B',
    bgTint: 'rgba(31, 111, 107, 0.10)',
    textClass: 'text-[#144A47]',
    shape: 'circle',
    glyph: '●',
  },
  {
    stroke: '#7A5A12',
    fill: '#A8801F',
    bgTint: 'rgba(168, 128, 31, 0.10)',
    textClass: 'text-[#7A5A12]',
    shape: 'triangle',
    glyph: '▲',
  },
];

export function getClassStyle(label: string, allLabels: string[]): ClassVisualStyle {
  const idx = Math.max(0, allLabels.indexOf(label));
  return PALETTE[idx % PALETTE.length];
}
