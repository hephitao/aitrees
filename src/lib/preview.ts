import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkit';
import sharp from 'sharp';
import { today } from './labs.ts';
import { logoFor } from './logos.ts';
import { statusOn } from './status.ts';
import { layoutTree, radiusFor, UNKNOWN_RADIUS } from './tree.ts';
import type { LabSnapshot, Status } from './types.ts';

/** Pictures shown when a link is shared. Always daylight: they sit in other people's pages. */
const WIDTH = 1200;
const HEIGHT = 630;
const INK = '#17241d';
const BRANCH = '#5b7a65';
const FILL: Record<Status, string> = {
  active: 'fill="#22753f"',
  retiring: 'fill="#f4b52a"',
  retired: 'fill="#f7ddd7" stroke="#c13a29" stroke-width="3"',
  unconfirmed: 'fill="#6d7a73"',
};

const loadFont = (name: string): Font => {
  const font = create(readFileSync(`node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`));
  if ('fonts' in font) throw new Error(`${name} holds several fonts`);
  return font;
};
const display = loadFont('bricolage-grotesque').getVariation({ wght: 700 });
const plain = loadFont('public-sans').getVariation({ wght: 600 });

/** Text as outlines, so the picture is the same on every computer. */
const write = (text: string, x: number, y: number, size: number, { font = display, color = INK, centered = false } = {}): { svg: string; width: number } => {
  const run = font.layout(text);
  const scale = size / font.unitsPerEm;
  const width = run.advanceWidth * scale;
  let pen = centered ? x - width / 2 : x;
  const outline = run.glyphs.map((glyph, i) => {
    const path = glyph.path.scale(scale, -scale).translate(pen, y).toSVG();
    pen += run.positions[i].xAdvance * scale;
    return path;
  });
  return { svg: `<path fill="${color}" d="${outline.join('')}"/>`, width };
};

/** A potted tree standing on `floor`, no larger than the space given. */
const plant = (lab: LabSnapshot, centerX: number, floor: number, maxWidth: number, maxHeight: number): string => {
  const tree = layoutTree(lab, today);
  const pot = 88;
  const scale = Math.min(maxWidth / tree.width, (maxHeight - pot) / tree.height);
  const branches = tree.branches.map((branch) =>
    `<path d="${branch.stem}" stroke-width="7"/>${branch.shoot ? `<path d="${branch.shoot}" stroke-width="5"/>` : ''}`).join('');
  const blooms = tree.blooms.map(({ model, x, y }) =>
    `<circle cx="${x}" cy="${y}" r="${((radiusFor('capability', model.capability) ?? UNKNOWN_RADIUS) * 1.15).toFixed(1)}" ${FILL[statusOn(model, today)]}/>`).join('');
  const size = lab.name.length > 8 ? 18 : 21;
  const nameLines = lab.name.length > 12 ? lab.name.split(' ') : [lab.name];
  const textWidth = Math.max(...nameLines.map((line) => write(line, 0, 0, size).width));
  const start = centerX - (textWidth + 34) / 2;
  const top = floor - pot;
  const logo = logoFor(lab.logo).replace(/ (?:width|height)="[^"]*"/g, '').replace('<svg ', `<svg x="${start}" y="${top + 38}" width="26" height="26" color="#fff" `);
  return `<g transform="translate(${centerX - tree.centerX * scale} ${top - tree.height * scale}) scale(${scale})">
    <g fill="none" stroke="${BRANCH}" stroke-linecap="round" stroke-linejoin="round">${branches}</g>${blooms}</g>
    <rect x="${centerX - 94}" y="${top}" width="188" height="18" rx="5" fill="#9c452c"/>
    <path d="M${centerX - 84} ${top + 18}h168l-13 70h-142z" fill="#b5563a"/>
    ${logo}${nameLines.map((line, i) => write(line, start + 34, top + 58 + (i - (nameLines.length - 1) / 2) * 19, size, { color: '#fff' }).svg).join('')}`;
};

const picture = (content: string): Promise<Buffer> =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#e6eee9"/>${content}</svg>`)).png({ palette: true }).toBuffer();

const shelf = (y: number): string => `<rect y="${y}" width="${WIDTH}" height="${HEIGHT - y}" fill="${BRANCH}"/>`;

export const labPreview = (lab: LabSnapshot): Promise<Buffer> => {
  const lines = (['active', 'retiring', 'retired'] as const).map((status, i) => {
    const count = lab.models.filter((model) => statusOn(model, today) === status).length;
    const y = 330 + i * 56;
    return `<circle cx="78" cy="${y - 11}" r="13" ${FILL[status]}/>${write(`${count} ${status}`, 108, y, 34, { font: plain }).svg}`;
  });
  return picture([
    write('AITREES', 64, 96, 34, { color: '#3f6b4e' }).svg,
    write(lab.name, 62, 206, lab.name.length > 9 ? 66 : 84).svg,
    write('model tree', 62, 264, 48).svg,
    ...lines,
    shelf(594),
    plant(lab, 850, 594, 600, 560),
  ].join(''));
};

export const gardenPreview = (labs: LabSnapshot[]): Promise<Buffer> =>
  picture([
    write('AI models, from first release to retirement', WIDTH / 2, 92, 50, { centered: true }).svg,
    write(`AITREES  ·  ${labs.length} labs`, WIDTH / 2, 140, 28, { font: plain, color: '#4b5d53', centered: true }).svg,
    shelf(594),
    ...labs.slice(0, 4).map((lab, i) => plant(lab, 165 + i * 290, 594, 262, 420)),
  ].join(''));
