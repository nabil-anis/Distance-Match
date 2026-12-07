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
    stroke: '#0A58CA',
    fill: '#0A66FF',
    bgTint: 'rgba(10, 102, 255, 0.10)',
    textClass: 'text-[#0A58CA]',
    shape: 'circle',
    glyph: '●',
  },
  {
    stroke: '#A34815',
    fill: '#C2591B',
    bgTint: 'rgba(194, 89, 27, 0.10)',
    textClass: 'text-[#A34815]',
    shape: 'triangle',
    glyph: '▲',
  },
  {
    stroke: '#116149',
    fill: '#147A5E',
    bgTint: 'rgba(20, 122, 94, 0.10)',
    textClass: 'text-[#116149]',
    shape: 'square',
    glyph: '■',
  },
  {
    stroke: '#5B37B7',
    fill: '#6D4AFF',
    bgTint: 'rgba(109, 74, 255, 0.10)',
    textClass: 'text-[#5B37B7]',
    shape: 'diamond',
    glyph: '◆',
  },
];

export function getClassStyle(label: string, allLabels: string[]): ClassVisualStyle {
  const idx = Math.max(0, allLabels.indexOf(label));
  return PALETTE[idx % PALETTE.length];
}
