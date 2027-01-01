# Portfolio

[![Live site](https://img.shields.io/badge/live-view-0B5D4B?style=flat-square)](https://ahnafmohsieu.github.io/Portfolio/) [![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey?style=flat-square)](LICENSE)

Single-page main portfolio plus `/cv/` and `/hub/` for Md. Mahin Ahmed — BBA in Finance & FinTech (United International University, Dhaka). Lists one shipped app (Ibadah Quest), static archives of three WordPress storefronts, five working manuscripts, and ten finance and business studies.

Live site: https://ahnafmohsieu.github.io/Portfolio/

<p align="center">
  <a href="https://ahnafmohsieu.github.io/Portfolio/">
    <img src="docs/screenshots/desktop.png" alt="Portfolio desktop view" width="100%">
  </a>
</p>

<details>
  <summary>Mobile view</summary>
  <p align="center">
    <img src="docs/screenshots/mobile.png" alt="Portfolio mobile view" width="320">
  </p>
</details>

## Included pages

- `/` — main portfolio (`index.html`, `styles.css`, `script.js`)
- `/cv/` — viewer switching between General and Banking CV PDFs (`cv/`)
- `/hub/` — compact project directory (`hub/`)

All pages share the same Alabaster & Emerald design system (`#FAF9F6`, `#FFFFFF`, `#0F1A1C`, `#0B5D4B`, plus dark mode) and `Fraunces` / `Plus Jakarta Sans` / `IBM Plex Mono` typography.

## Tests

```bash
node --test tests/site.test.js
```

Checks semantic landmarks, design tokens, no inline event handlers, exact local links and assets (images, PDFs, XLSX, CV editions), non-blank `og.png`, valid JavaScript, and that manuscripts are never labeled published or peer-reviewed.

## Deployment

Served by GitHub Pages from `main` / `/ (root)`. No build step or dependencies.

## Known limitations

- The three WordPress storefronts are static captures hosted under [Websites](https://ahnafmohsieu.github.io/Websites/). Browsing works; PHP/MySQL checkout is replaced by a client-side Demo Cart (no real orders or payments).
- The five research PDFs are working manuscripts prepared for submission, not published articles.
- `Sundarban Honey Co.` (`report-10`) is an earlier course business plan kept separately under the `Earlier` filter.

## License

All rights reserved. See [LICENSE](LICENSE).
