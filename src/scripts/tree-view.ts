import type { LabSnapshot, Model } from '../lib/types.ts';
import { bloomName, formatDate, statusOn } from '../lib/status.ts';
import { dayAt, radiusFor, UNKNOWN_RADIUS, type Anchor, type Measure } from '../lib/tree.ts';
import { renderDetails } from './details.ts';

const $ = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};

const lab = JSON.parse($('#lab-data').textContent!) as LabSnapshot & { today: string };
const models = new Map(lab.models.map((model) => [model.id, model]));
const families = new Map(lab.families.map((family) => [family.id, family.name]));
const svg = $<SVGSVGElement>('[data-tree]');
const stage = $<HTMLElement>('#stage');
const slider = $<HTMLInputElement>('#time');
const dateLabel = $<HTMLOutputElement>('#date');
const nowButton = $<HTMLButtonElement>('#now');
const panel = $<HTMLElement>('#panel');
const overview = $<HTMLElement>('#overview');
const details = $<HTMLElement>('#details');
const detailsBody = $<HTMLElement>('#details-body');
const grownRect = $<SVGRectElement>('[data-grown]');

const anchors = JSON.parse(svg.dataset.anchors!) as Anchor[];
const crownY = anchors.at(-1)!.y;
const soilY = svg.viewBox.baseVal.height;
const firstY = anchors[0].y;
const { today } = lab;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

type Bloom = { node: SVGGElement; head: SVGGElement; model: Model; x: number; y: number; shown?: boolean; status?: string };
const blooms: Bloom[] = [...svg.querySelectorAll<SVGGElement>('.bloom')].map((node) => ({
  node,
  head: node.querySelector<SVGGElement>('.head')!,
  model: models.get(node.dataset.id!)!,
  x: Number(node.dataset.x),
  y: Number(node.dataset.y),
}));
const familyLabels = [...svg.querySelectorAll<SVGTextElement>('.families text')].map((node) => ({ node, y: Number(node.dataset.y) }));

// ---- Time -----------------------------------------------------------------

/** 0 is the first release, 1 is today. */
let progress = 1;
let selected: string | undefined;

const isoDay = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);
const shownDay = (): string => (progress >= 1 ? today : isoDay(dayAt(anchors, firstY + (crownY - firstY) * progress)));

const showGrowth = (y: number, day: string): void => {
  // Everything above the clip is still to come. At full height leave room for the crown.
  const top = y <= crownY + 0.5 ? 0 : y;
  grownRect.setAttribute('y', String(top));
  grownRect.setAttribute('height', String(Math.max(0, soilY - top)));
  for (const bloom of blooms) {
    const shown = bloom.y >= y - 0.5;
    if (shown !== bloom.shown) {
      bloom.shown = shown;
      bloom.node.classList.toggle('unborn', !shown);
      bloom.node.setAttribute('aria-hidden', String(!shown));
    }
    const status = statusOn(bloom.model, day, today);
    if (status !== bloom.status) {
      bloom.status = status;
      bloom.node.dataset.status = status;
      bloom.node.setAttribute('aria-label', bloomName(bloom.model, families.get(bloom.model.family)!, status));
    }
  }
  for (const label of familyLabels) label.node.classList.toggle('unborn', label.y < y - 0.5);
};

const setProgress = (next: number): void => {
  progress = Math.min(1, Math.max(0, next));
  const day = shownDay();
  showGrowth(firstY + (crownY - firstY) * progress, day);
  slider.value = String(Math.round(progress * 1000));
  slider.setAttribute('aria-valuetext', formatDate(day));
  dateLabel.textContent = formatDate(day);
  nowButton.disabled = progress >= 1;
  if (selected) {
    if (models.get(selected)!.released > day) select(undefined);
    else fillDetails();
  }
};

let animation = 0;
const grow = (duration = 900): void => {
  cancelAnimationFrame(animation);
  document.documentElement.classList.remove('intro');
  if (calm.matches) return setProgress(1);
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    // The intro rises from the soil, a little below the first release.
    showGrowth(soilY + (crownY - soilY) * eased, today);
    if (t < 1) animation = requestAnimationFrame(step);
    else setProgress(1);
  };
  showGrowth(soilY + 1, today);
  animation = requestAnimationFrame(step);
};

let pending = 0;
let target = 1;
const scrubBy = (delta: number): void => {
  cancelAnimationFrame(animation);
  target = Math.min(1, Math.max(0, (pending ? target : progress) + delta));
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    setProgress(target);
  });
};

let releaseAt = 0;
stage.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey) {
      event.preventDefault();
      setZoom(zoom * Math.exp(-event.deltaY * 0.002), event);
      return;
    }
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const back = event.deltaY < 0;
    // Hand the wheel back to the page once the tree has nowhere left to go.
    if (back && window.scrollY > 0) return;
    const position = pending ? target : progress;
    if (!back && position >= 1) {
      if (performance.now() < releaseAt) event.preventDefault();
      return;
    }
    event.preventDefault();
    const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    scrubBy(pixels / 2600);
    if (!back) releaseAt = performance.now() + 350;
  },
  { passive: false },
);

slider.addEventListener('input', () => {
  cancelAnimationFrame(animation);
  setProgress(Number(slider.value) / 1000);
});
nowButton.addEventListener('click', () => { setProgress(1); slider.focus(); });
$('#replay').addEventListener('click', () => grow(2400));

// ---- Zoom and pan ---------------------------------------------------------

const plant = $<HTMLElement>('.plant');
let zoom = 1;
const setZoom = (next: number, at?: { clientX: number; clientY: number }): void => {
  const box = stage.getBoundingClientRect();
  const x = at ? at.clientX - box.left : box.width / 2;
  const y = at ? at.clientY - box.top : box.height / 2;
  const before = plant.offsetWidth;
  const ratioX = (stage.scrollLeft + x) / plant.offsetWidth;
  const ratioY = (stage.scrollTop + y) / plant.offsetHeight;
  zoom = Math.min(3, Math.max(0.5, next));
  plant.style.setProperty('--zoom', zoom.toFixed(3));
  if (plant.offsetWidth === before) return;
  stage.scrollLeft = ratioX * plant.offsetWidth - x;
  stage.scrollTop = ratioY * plant.offsetHeight - y;
};
$('#zoom-in').addEventListener('click', () => setZoom(zoom * 1.25));
$('#zoom-out').addEventListener('click', () => setZoom(zoom / 1.25));

let drag: { x: number; y: number; left: number; top: number } | undefined;
stage.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('.bloom')) return;
  drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('pointermove', (event) => {
  if (!drag) return;
  stage.scrollLeft = drag.left - (event.clientX - drag.x);
  stage.scrollTop = drag.top - (event.clientY - drag.y);
});
for (const type of ['pointerup', 'pointercancel'] as const) stage.addEventListener(type, () => { drag = undefined; });

// ---- Selection ------------------------------------------------------------

const bloomOf = (id: string): Bloom | undefined => blooms.find((bloom) => bloom.model.id === id);

function fillDetails(): void {
  const model = models.get(selected!)!;
  const day = shownDay();
  const key = `${model.id} ${statusOn(model, day, today)} ${progress >= 1}`;
  if (detailsBody.dataset.key === key) return;
  detailsBody.dataset.key = key;
  detailsBody.replaceChildren(
    renderDetails(lab, model, { status: statusOn(model, day, today), day, isToday: progress >= 1, onSelect: (id) => select(id) }),
  );
}

/** Scrolls the stage, never the page, and only when the bloom is out of sight. */
function reveal(bloom: Bloom, glide = false): void {
  const scale = plant.offsetWidth / svg.viewBox.baseVal.width;
  const x = plant.offsetLeft + bloom.x * scale;
  const y = bloom.y * scale;
  const edge = 40;
  let left: number | undefined;
  let top: number | undefined;
  if (x < stage.scrollLeft + edge || x > stage.scrollLeft + stage.clientWidth - edge) left = x - stage.clientWidth / 2;
  if (y < stage.scrollTop + edge || y > stage.scrollTop + stage.clientHeight - edge) top = y - stage.clientHeight / 2;
  if (left !== undefined || top !== undefined) stage.scrollTo({ left, top, behavior: glide && !calm.matches ? 'smooth' : 'instant' });
}

/** The way from the soil to one bloom, along its own branch. */
function routeTo(bloom: Bloom): string {
  const branch = svg.querySelector<SVGGElement>(`.branches g[data-family="${bloom.model.family}"]`)!;
  let route = branch.querySelector('.stem')!.getAttribute('d')!;
  const shoot = branch.querySelector('.shoot')?.getAttribute('d') ?? '';
  for (const part of shoot.split(/(?=M)/).filter(Boolean)) {
    const [x, y] = part.split(/[ C]/).slice(-2).map(Number);
    if (part.includes('Q')) {
      // Twins hang from a fork; follow only the side that was chosen.
      if (x === bloom.x && y === bloom.y) route += part;
    } else if (y >= bloom.y) route += part.slice(part.indexOf('C'));
  }
  return route;
}

const saps = $<SVGGElement>('.saps');
function runSap(bloom: Bloom | undefined, animate: boolean): void {
  if (!bloom) return saps.replaceChildren();
  const sap = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  sap.setAttribute('class', 'sap');
  sap.setAttribute('d', routeTo(bloom));
  saps.replaceChildren(sap);
  if (!animate || calm.matches) return;
  const length = sap.getTotalLength();
  sap.animate([{ strokeDasharray: `0 ${length}` }, { strokeDasharray: `${length} ${length}` }], { duration: 380, easing: 'cubic-bezier(.4, 0, .3, 1)' });
}

function select(id: string | undefined, { remember = true } = {}): void {
  const previous = selected;
  selected = id && models.has(id) ? id : undefined;
  for (const bloom of blooms) {
    const on = bloom.model.id === selected;
    bloom.node.classList.toggle('selected', on);
    bloom.node.classList.toggle('kin', Boolean(selected) && bloom.model.family === models.get(selected!)!.family);
    bloom.node.setAttribute('aria-pressed', String(on));
  }
  const family = selected && models.get(selected)!.family;
  svg.classList.toggle('focused', Boolean(selected));
  for (const node of svg.querySelectorAll<SVGElement>('.branches g, .families text')) node.classList.toggle('lit', node.dataset.family === family);
  overview.hidden = Boolean(selected);
  details.hidden = !selected;
  panel.classList.toggle('open', Boolean(selected));
  if (selected) {
    // A replacement may be newer than the date on screen.
    if (models.get(selected)!.released > shownDay()) setProgress(1);
    makeReachable(bloomOf(selected)!);
    fillDetails();
    reveal(bloomOf(selected)!, remember);
    if (selected !== previous) {
      runSap(bloomOf(selected), remember);
      if (remember && !calm.matches) {
        detailsBody.animate([{ opacity: 0, transform: 'translateY(.6rem)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
    }
  } else {
    runSap(undefined, false);
    delete detailsBody.dataset.key;
    detailsBody.replaceChildren();
  }
  if (remember && selected !== previous) {
    const url = new URL(location.href);
    if (selected) url.searchParams.set('model', selected);
    else url.searchParams.delete('model');
    history.replaceState(null, '', url);
  }
}

const close = (): void => {
  const id = selected;
  select(undefined);
  if (id) bloomOf(id)?.node.focus();
};
$('#close').addEventListener('click', close);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && selected) close();
});

for (const bloom of blooms) bloom.node.addEventListener('click', () => select(bloom.model.id));

// ---- Keyboard: one tab stop, arrows walk the branches ----------------------

function makeReachable(bloom: Bloom): void {
  for (const other of blooms) other.node.tabIndex = other === bloom ? 0 : -1;
}

const neighbour = (from: Bloom, key: string): Bloom | undefined => {
  const visible = blooms.filter((b) => b.shown && b !== from);
  const upright = key === 'ArrowUp' || key === 'ArrowDown';
  const sign = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  // Along a branch the next version is the nearest in height, whichever side it leans to.
  const distance = (b: Bloom) => (upright ? Math.abs(b.y - from.y) + Math.abs(b.x - from.x) / 1000 : Math.hypot(b.x - from.x, (b.y - from.y) * 4));
  return visible
    .filter((b) => (upright ? (b.y - from.y) * sign > 1 && b.model.family === from.model.family : (b.x - from.x) * sign > 1))
    .sort((a, b) => distance(a) - distance(b))[0];
};

svg.addEventListener('keydown', (event) => {
  const current = blooms.find((b) => b.node === document.activeElement);
  if (!current) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    select(current.model.id);
    detailsBody.querySelector<HTMLElement>('h2')?.focus();
  } else if (event.key.startsWith('Arrow')) {
    event.preventDefault();
    const next = neighbour(current, event.key);
    if (next) {
      makeReachable(next);
      next.node.focus({ preventScroll: true });
      reveal(next);
    }
  }
});

// ---- Bloom size -----------------------------------------------------------

const measure = $<HTMLSelectElement>('#measure');
measure.addEventListener('change', () => {
  const key = measure.value as Measure;
  for (const bloom of blooms) {
    const radius = radiusFor(key, bloom.model[key]);
    bloom.head.style.setProperty('--r', (radius ?? UNKNOWN_RADIUS).toFixed(1));
    bloom.node.classList.toggle('unmeasured', radius === undefined);
  }
});

// ---- Start ----------------------------------------------------------------

stage.scrollLeft = plant.offsetLeft + plant.offsetWidth * (blooms.find((b) => b.model.family === lab.families[0].id)!.x / svg.viewBox.baseVal.width) - stage.clientWidth / 2;
makeReachable(blooms.reduce((newest, b) => (b.model.released > newest.model.released ? b : newest)));

const readUrl = (): string | undefined => new URLSearchParams(location.search).get('model') ?? undefined;
const wanted = readUrl();
if (wanted && models.has(wanted)) {
  document.documentElement.classList.remove('intro');
  setProgress(1);
  select(wanted, { remember: false });
} else grow();
