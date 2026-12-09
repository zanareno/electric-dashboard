<div align="center">

**English (en-GB)** · [Português (pt-PT)](README.pt-PT.md)

# ⚡ Electric Dashboard

**See what your home really uses, straight from your E-Redes meter readings.**

**[▶ Open the app](https://zanareno.github.io/electric-dashboard/)**

[![CI](https://github.com/zanareno/electric-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/zanareno/electric-dashboard/actions/workflows/ci.yml)
[![Licence: AGPL v3](https://img.shields.io/badge/licence-AGPL--3.0-blue.svg)](LICENSE)

<img src="docs/dashboard-light.png" alt="Dashboard with sample data, light theme" width="860">

</div>

## What it is

Electric Dashboard is a small, privacy-first web app for households in Portugal. You import the Excel file that **E-Redes** (the Portuguese electricity distribution operator) lets you download from its *Balcão Digital*, and the app turns thousands of 15-minute readings into clear charts and useful findings.

Everything runs in your browser. Your file is never uploaded anywhere.

## Features

- **Drag-and-drop import** of the E-Redes `.xlsx` export (also reads similar CSV/Excel files).
- **Headline figures**: energy taken from the grid, energy exported (solar panels), peak power and base load (what is always switched on).
- **Trend chart** by day, week or month, with grid consumption above the axis and export below it.
- **A typical day**: average power per hour, with weekdays and weekends shown separately.
- **Heat map** of average power by weekday and hour.
- **Your tariff: flat, two-period or three-period** (*simples, bi-horário, tri-horário*): pick yours and every projection follows it: monthly and yearly cost, daily bars split by period, off-peak and peak bands on the typical day, and the yearly cost of the always-on load. A comparison shows how much each of the three would cost per year. Under *Set the prices from your contract* you only see the fields for your tariff; the other tariffs' prices are tucked away and used only for the comparison.
- **Estimated bill with contracted power and VAT**: choose your contracted power and its daily price, tick *large family* if it applies, and see energy, power, VAT and the total for the period, per month and per year. The projection and the tariff comparison use this total.
- **Selling your surplus: gross and net**: if you have solar and sell what you export, enter your sale price (€/kWh) and your IRS rate in the tariff card. The app shows the gross sale, the income tax on it, the net sale, the cost of grid energy and the net result, for the period, per month and per year, and uses the net figure in the projection and the tariff comparison.
  - **How the tax is estimated (Portugal):** surplus sales are Category B income. Up to €1,000 a year is excluded from IRS (CIRS art. 12(11), installations up to 1 MW). Above that, under the simplified regime, 15% of the excess is taxed at your marginal rate. As a rule there is no VAT (CIVA art. 53) and no social security if it is your only activity. Sales are projected over a year to check the €1,000 limit. This is an estimate, not tax advice.
- **Meter vs. net balance**: *Meter (billing)* uses the separate import and export registers, which is what you are billed on. *Net balance* uses the value measured at the installation, consumption minus injection for each 15 minutes.
- **Fun facts**: phantom load and its yearly cost, hungriest hour, weekday vs. weekend, record day, how much of your export happens around midday.
- **Heaviest days** ranking.
- **Portuguese and English** interface (PT / EN switch at the top).
- **Light and dark themes** (sun / moon switch at the top).
- **Optional local storage**: a consent banner asks whether to keep your data in this browser. If you accept, you don't need to import your files again, and each new file is **merged** with the readings you already have (same CPE).
- **Sample data** to try the app without a file, with a *Grid export: With / Without* switch to see how it looks for a home that produces and exports energy (solar, wind or both) and one that only imports from the grid.

<img src="docs/dashboard-dark.png" alt="Dashboard in Portuguese with the dark theme" width="860">

## How to get your E-Redes file

1. Sign in to the [E-Redes Balcão Digital](https://balcaodigital.e-redes.pt/).
2. Go to your installation's consumption readings (*Consumos* / *Leituras*).
3. Choose the period and export the 15-minute readings to Excel.
4. Drop the downloaded file into the app.

## File format

The E-Redes export has one sheet, *Dados de Energia*, with a few metadata rows (CPE, start and end date, interval) followed by this table:

| Column | Meaning |
|---|---|
| `Contador` | Meter number |
| `Data` | Date, `YYYY/MM/DD` |
| `Hora` | Time `HH:MM`, marking the **end** of each 15-minute interval (`00:15` … `00:00` of the next day) |
| `Consumo registado, Ativa (kW)` | Average power drawn from the grid in the interval |
| `Injeção registada, Ativa (kW)` | Average power exported to the grid in the interval |
| `Consumo / Injeção medido na IC, Ativa (kW)` | Net values measured at the installation (with self-consumption) |
| `Estado` | `Real` or `Estimado` for each value |

Values use a decimal comma and `-` for zero. Energy is computed as `kW × 0.25 h`. The parser (`src/lib/parse.ts`) also copes with kWh columns, a combined date-time column, Excel date cells and CSV files.

### How the analyses are calculated

- **Base load**: for each night, the lowest hourly consumption between 00:00 and 06:00 (when there is no sun); the median across nights.
- **Tariff periods** (*ciclo diário*): off-peak 22:00–08:00; peak 09:00–10:30 and 18:00–20:30 in winter time, 10:30–13:00 and 19:30–21:00 in summer time; mid-peak the rest.
- **Costs** form an estimated bill: energy + contracted power (kVA and €/day) + VAT. VAT (mainland Portugal): with power up to 6.9 kVA, the first 200 kWh of every 30 days pay 6% (300 kWh for large families) and the rest 23%; the power term pays 6% up to 3.45 kVA and 23% above (simplified: on the bill the reduced rate applies only to the fixed part of the access tariff). Not included: audiovisual contribution, excise duty (IEC) and the DGEG fee. The default prices are examples: enter the ones on your bill.

## Privacy

- The file is read with [SheetJS](https://sheetjs.com/) inside your browser. There is no server and no analytics.
- Nothing is stored unless you accept the banner. Then readings and preferences go to the browser's `localStorage` only, and you can delete them at any time from the link at the bottom of the page.

## Running it locally

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/zanareno/electric-dashboard.git
cd electric-dashboard
npm install
npm run dev          # development server at http://localhost:5173
```

Other scripts:

| Script | What it does |
|---|---|
| `npm run build` | Production build in `dist/` |
| `npm run build:single` | One self-contained `index.html` (all CSS and JS inlined) |
| `npm run preview` | Serves the production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Lint with oxlint |

## Deploying

It is a static site, so any static host works. The live version is published to **GitHub Pages** by `.github/workflows/pages.yml` on every push to `main`.

- **Vercel**: import the repository; the Vite preset is detected (build `npm run build`, output `dist`).
- **Netlify / Cloudflare Pages / GitHub Pages**: build command `npm run build`, publish directory `dist`.

## Tech stack

- [Vite](https://vite.dev/) + [React 19](https://react.dev/) + TypeScript
- [Tailwind CSS v4](https://tailwindcss.com/)
- Components in the style of [shadcn/ui](https://ui.shadcn.com/), built on [Radix UI](https://www.radix-ui.com/)
- [Recharts](https://recharts.org/) for charts
- [SheetJS](https://sheetjs.com/) for reading Excel files
- [Lucide](https://lucide.dev/) icons and the [Geist](https://vercel.com/font) typeface

## Project structure

```
src/
├── App.tsx                 # Layout, top bar, consent, dashboard sections
├── components/ui/          # Card, Button, Tabs, segmented toggle (shadcn-style)
├── lib/
│   ├── parse.ts            # E-Redes Excel/CSV parser
│   ├── analysis.ts         # Aggregations, tariff periods, insights
│   ├── i18n.tsx            # Portuguese and English texts
│   └── sample.ts           # Sample data generator
└── index.css               # Theme tokens (light and dark)
```

## Contributing

Ideas, bug reports and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md). If your E-Redes file is not read correctly, open an issue describing its columns, but **never attach your real file**: it contains your CPE and personal consumption data.

## Licence

[GNU Affero General Public License v3.0](LICENSE).

This project is not affiliated with or endorsed by E-Redes.
