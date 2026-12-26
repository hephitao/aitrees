import type { LabSnapshot, Model, Status } from '../lib/types.ts';
import { formatDate, STATUS_TEXT } from '../lib/status.ts';

const MISSING = 'Not published';

const compact = (n: number): string => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 3 });
const price = (n: number | undefined): string => (n === undefined ? MISSING : `${dollars.format(n)} / 1M tokens`);

const element = (tag: string, text = '', className = ''): HTMLElement => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
};

const explain = (model: Model, status: Status, day: string, isToday: boolean): string => {
  if (!isToday && status !== model.status) return status === 'unconfirmed'
    ? `It has since been retired, but the lab gives no date.`
    : `On ${formatDate(day)}. Today it is ${STATUS_TEXT[model.status].toLowerCase()}.`;
  if (status === 'retired' && model.shutdownDate) return `The API stopped serving it on ${formatDate(model.shutdownDate)}.`;
  if (status === 'retiring') {
    return model.shutdownDate ? `It stops working on ${formatDate(model.shutdownDate)}.` : 'Retirement announced. The date is not set yet.';
  }
  if (status === 'retired') return 'The lab has retired it without giving a date.';
  if (status === 'unconfirmed') return 'No source confirms its current status.';
  if (model.openWeights) return 'The weights are public, so anyone can keep running it.';
  if (model.notBefore) return `The lab says it won't retire before ${formatDate(model.notBefore)}.`;
  return 'No retirement announced.';
};

export const renderDetails = (
  lab: LabSnapshot,
  model: Model,
  view: { status: Status; day: string; isToday: boolean; onSelect: (id: string) => void },
): DocumentFragment => {
  const fragment = document.createDocumentFragment();
  const family = lab.families.find((f) => f.id === model.family)!.name;

  const heading = element('h2', model.name);
  heading.tabIndex = -1;
  const state = element('p', '', 'state');
  state.dataset.status = view.status;
  state.append(element('i', '', 'key'), element('b', STATUS_TEXT[view.status]));
  fragment.append(heading, state, element('p', explain(model, view.status, view.day, view.isToday)));

  if (model.replacement) {
    const line = element('p', 'Recommended replacement: ');
    const target = lab.models.find((m) => m.id === model.replacement);
    if (target) {
      const button = element('button', target.name, 'link') as HTMLButtonElement;
      button.type = 'button';
      button.addEventListener('click', () => view.onSelect(target.id));
      line.append(button);
    } else line.append(element('b', model.replacement));
    fragment.append(line);
  }

  if (view.status === 'retired' && model.openWeights) {
    fragment.append(element('p', 'Its weights are public, so copies can still run elsewhere.'));
  }

  const facts: [string, string][] = [
    ['Family', family],
    ['Released', formatDate(model.released)],
  ];
  if (model.noticeDate) facts.push(['Retirement notice', formatDate(model.noticeDate)]);
  if (model.shutdownDate) facts.push(['Shutdown', formatDate(model.shutdownDate)]);
  facts.push(['Capability score', model.capability?.toFixed(1) ?? 'Not scored'], ['Parameters', model.parameters ? compact(model.parameters) : MISSING]);
  // The price catalogue only covers models still on sale.
  if (model.context) facts.push(['Context window', `${compact(model.context)} tokens`]);
  if (model.maxOutput) facts.push(['Longest answer', `${compact(model.maxOutput)} tokens`]);
  if (model.inputPrice !== undefined) facts.push(['Input price', price(model.inputPrice)], ['Output price', price(model.outputPrice)]);
  if (model.inputs?.length) facts.push(['Accepts', model.inputs.map((i) => (i === 'pdf' ? 'PDF' : i)).join(', ')]);
  if (model.limitedAccess) facts.push(['Access', 'Selected customers only']);
  facts.push(['API name', model.id]);

  const list = element('dl');
  for (const [term, value] of facts) list.append(element('dt', term), element('dd', value));
  fragment.append(list);

  const source = element('a', lab.officialStatus ? `${lab.name}'s own page` : 'models.dev') as HTMLAnchorElement;
  source.href = model.statusSource ?? lab.lifecycleUrl;
  const sourceLine = element('p', 'Status source: ', 'source');
  sourceLine.append(source);
  fragment.append(sourceLine);
  return fragment;
};
