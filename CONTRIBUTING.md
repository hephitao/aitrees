# Contributing to AITREES

Thanks for helping. You can contribute without writing code: a link to an official page that shows we are wrong is enough.

- [Report something](#report-something)
- [Set up the project](#set-up-the-project)
- [Fix or add a model](#fix-or-add-a-model)
- [Add a lab](#add-a-lab)
- [Fix a reader that broke](#fix-a-reader-that-broke)
- [Send a pull request](#send-a-pull-request)

## Report something

Search the open issues first, then pick the form that fits: wrong data, missing model or lab, a bug, or an idea. Everything in the project is in English, so please write in English too. A machine translation is fine.

For security problems, follow [SECURITY.md](SECURITY.md) and don't open an issue.

## Set up the project

You need Node.js 22.18 or newer.

```bash
npm install
npx playwright install chromium
npm run dev
```

The site opens at <http://localhost:4321>. The data is already in the repository, so you only need `npm run sync` when you change how it is collected.

## Fix or add a model

**Don't edit `data/labs/*.json`.** The sync writes those files and would undo your change.

Models are listed in [`src/lib/curation.ts`](src/lib/curation.ts) (Anthropic and OpenAI) and [`src/lib/curation-more.ts`](src/lib/curation-more.ts) (everyone else). A model is one line:

```ts
model('gemini-3.6-flash', 'Gemini 3.6 Flash', '3.6', 'flash'),
//     API id              full name           bloom  family
```

The sync looks up the rest. Add a last argument only when something doesn't match:

| Field | When to use it |
| --- | --- |
| `epoch` | Epoch AI uses another name for the model |
| `released` | Epoch AI has no date, or has the date of something else |
| `aliases` | The lab uses more than one id for the same model |
| `parameters` | The lab published the number itself |
| `ended` | An official page the sync doesn't read says it was retired: `{ on: '2025-09-29', source: 'https://…' }` |

Then update that lab and look at its tree:

```bash
npm run sync -- google
npm run dev
```

Keep the text for the bloom to five characters or fewer.

### What counts as a source

- For status and dates, only the lab's own site, documentation or official account.
- News, forums and leaks don't count, even when they are probably right.
- If no source confirms a status, leave it. Gray is the honest answer.

We cover text and multimodal models. Image, audio, video and embedding models are out of scope for now, and so are dated snapshots of a model that is already listed.

## Add a lab

Open an issue first, so we can agree on whether it fits. Then:

1. Add the lab to `src/lib/curation-more.ts` with its families and models. The first family becomes the central stem.
2. Import its logo in `src/lib/logos.ts`.
3. If it has a retirement page, write a reader in `scripts/parsers.ts` and register it in `scripts/sources.ts`. Set `atLeast` a little below the number of models the page lists today.
4. If it has none, set `officialStatus: false`. The site then tells visitors where the status comes from.
5. Add its slug to `BY_USE` in `src/lib/labs.ts`, with the figure that justifies its place.
6. Add a test for the reader in `tests/unit/labs.test.ts`, using a short excerpt copied from the real page.
7. Run `npm run sync -- your-lab`, and commit the new JSON file with the rest.

## Fix a reader that broke

When a lab redesigns its page, the sync fails for that lab and keeps the last good data. To fix it, run `npm run sync -- the-lab`, compare the page with the reader in `scripts/parsers.ts`, and add an excerpt of the new format to the tests.

A reader should return nothing rather than guess. Please don't lower `atLeast` or loosen `findProblems` just to make an error go away.

## Send a pull request

1. Fork the repository and create a branch.
2. Keep it to one subject. Two small pull requests are easier to review than one large one.
3. Run the same checks we do:

   ```bash
   npm run check
   npm test
   npm run build
   npm run test:e2e
   ```

4. Fill in the template. For data, include the official link. For anything visible, add a screenshot in day and night mode.

Please open an issue before starting a large change or adding a dependency.

For visible changes, also check that:

- It works with the keyboard and at phone width.
- It stays still when the visitor's system asks for reduced motion.
- Status never depends on color alone.

Your contribution is released under the [MIT license](LICENSE).
