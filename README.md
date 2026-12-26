<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
    <img src="docs/images/logo.svg" alt="AITREES" width="320">
  </picture>
</p>

<p align="center">
  AI labs as potted trees: which models are active, which are about to be retired, and which are gone.
</p>

<p align="center">
  <a href="https://aitrees.pages.dev"><b>aitrees.pages.dev</b></a>
</p>

<p align="center">
  <a href="https://github.com/hephitao/aitrees/actions/workflows/checks.yml"><img src="https://github.com/hephitao/aitrees/actions/workflows/checks.yml/badge.svg?branch=main" alt="Checks"></a>
</p>

<p align="center">
  <a href="LICENSE">MIT license</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="#where-the-data-comes-from">Data sources</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/garden-night.png">
  <img src="docs/images/garden-day.png" alt="The garden: one potted tree per AI lab, with green, yellow and red blooms">
</picture>

AITREES is a static website that draws each AI lab as a tree. A branch is a model family, a bloom is one version, and higher blooms are newer. Models get retired often, sometimes with a few weeks' notice, and the dates are spread over a dozen documentation pages. This puts them in one picture.

## What you can do with it

- **See status at a glance.** Green is active, yellow has a shutdown announced, red is retired, and gray means no source confirms it.
- **Go back in time.** Scroll up on a tree, or drag the date, to see what was running on any day.
- **Open a model** for its dates, replacement, context window, price, parameters and the page that proves its status.
- **Compare by size.** Blooms can follow capability, parameters, context window or input price.
- **Find any model.** Search by name, lab or version, and filter by status or open weights. The link keeps your choices.
- **Check what is next.** The garden lists every announced shutdown, soonest first.

![The Anthropic tree with Claude Opus 4.5 selected and its details beside it](docs/images/tree.png)

## Run it locally

You need [Node.js](https://nodejs.org) 22.18 or newer. No API keys or accounts.

```bash
npm install
npm run dev
```

Then open <http://localhost:4321>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site and reloads as you edit |
| `npm run sync` | Downloads the sources again and updates `data/labs` |
| `npm run sync -- openai qwen` | The same, for the labs you name |
| `npm run check` | Checks types |
| `npm test` | Tests the readers, the sync, the search and the tree layout |
| `npm run build` | Builds the site into `dist` |
| `npm run test:e2e` | Tests the built site in a browser, accessibility included |

The browser tests need `npx playwright install chromium` once, and a fresh `npm run build`.

Every push to `main` that passes the checks goes live on Cloudflare Pages, and so does each sync, every six hours. If one of them fails, the site keeps its last good version and an issue opens in this repository.

To publish a copy, set its address in [`src/lib/site.ts`](src/lib/site.ts) and `PROJECT` in [`deploy.yml`](.github/workflows/deploy.yml), then add the secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` to your repository.

## Where the data comes from

| Data | Source |
| --- | --- |
| Retirement status and dates | Each lab's own documentation |
| Release dates, parameters, capability scores | [Epoch AI](https://epoch.ai/data/ai-models) |
| Prices, context windows, current catalog | [models.dev](https://models.dev) |

`npm run sync` reads all of them and writes one JSON file per lab. Git keeps the history, so there is no database. If a source is down, changes format or comes back nearly empty, that lab keeps its last good file and the others still update.

Things worth knowing before you rely on it:

- Meta, NVIDIA and Microsoft publish no retirement page that we could find. Their models count as active while the weights are public or the model is still on sale.
- Status is about the lab's own API. A retired model with public weights may still run elsewhere, and its panel says so.
- Unpublished numbers stay blank. We don't show leaked or guessed parameter counts.
- The "Most used" order is an estimate, reviewed by hand. Its figures and dates are in [`src/lib/labs.ts`](src/lib/labs.ts).
- For a production decision, follow the source link in the model's panel.

## How it is built

[Astro](https://astro.build) renders every tree as SVG at build time, and a small TypeScript file adds the interaction. There is no UI framework and no server.

```text
data/labs/          One JSON file per lab, written by the sync
scripts/            The sync: sources, page readers and safety checks
src/lib/            Curated model lists, status rules and tree layout
src/components/     Page layout, pots and tree drawing
src/scripts/        Interaction in the browser
src/pages/          The garden and the page of each lab
tests/              Unit and browser tests
```

## Contributing

Corrections are the most useful thing you can send, and most take one line. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to fix a date, add a model or add a lab. If you don't want to edit code, open an issue with a link to the official page.

Please report security problems privately, as described in [SECURITY.md](SECURITY.md). Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License and credits

The code is under the [MIT license](LICENSE). That license doesn't cover:

- Epoch AI's data, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the credit if you reuse it.
- Lab names and logos, which belong to their owners. The files come from [Lobe Icons](https://github.com/lobehub/lobe-icons).

The catalog from models.dev is under the MIT license. The typefaces are Bricolage Grotesque and Public Sans, under the SIL Open Font License.

AITREES is independent and not affiliated with any lab it shows.
