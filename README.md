# Portfolio

[![Live site](https://img.shields.io/badge/live-view-0E5A6B?style=flat-square)](https://ahnafmohsieu.github.io/Portfolio/) [![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey?style=flat-square)](LICENSE)

Single-page portfolio for Md. Mahin Ahmed — BBA in Finance & FinTech (United International University, Dhaka). Lists shipped apps, static archives of three WordPress storefronts, five unpublished research manuscripts, and ten finance and business deliverables.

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

All three pages share the same Petrol & Paper palette (`#F4F6F8`, `#FFFFFF`, `#14202B`, `#0E5A6B`) and `IBM Plex` typography.

## Tests

```bash
node --test tests/site.test.js
```

Checks semantic landmarks, design tokens, no inline event handlers, exact local links and assets (images, PDFs, XLSX, CV editions), non-blank `og.png`, valid JavaScript, and that manuscripts are never labeled published or peer-reviewed.

## Deployment

Served by GitHub Pages from `main` / `/ (root)`. No build step or dependencies.

## Known limitations

- The three WordPress storefronts are static captures hosted under [Websites](https://ahnafmohsieu.github.io/Websites/). Browsing works; PHP/MySQL actions (cart, checkout, account) are intercepted client-side.
- The five research PDFs are working manuscripts prepared for submission, not published articles.
- `Sundarban Honey Co.` (`report-10`) is an unmodified earlier business plan kept separately under the `Earlier` filter.

## License

All rights reserved. See [LICENSE](LICENSE).
