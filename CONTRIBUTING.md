# Contributing

Thanks for helping to improve Electric Dashboard! Contributions in English or Portuguese are both welcome.

## Getting started

```bash
npm install
npm run dev
```

Before opening a pull request, make sure these pass:

```bash
npm run typecheck
npm run lint
npm run build
```

## Guidelines

- Keep the app **client-side only**: no servers, no analytics, no third-party requests with user data.
- Every visible text lives in `src/lib/i18n.tsx`. Add new strings in **both** Portuguese (pt-PT) and English (en-GB).
- Check both the light and dark themes and a narrow (360 px) screen.
- Keep pull requests small and focused, and describe what changed and why.

## Reporting a file that doesn't parse

Open an issue with the sheet name, the header row and two or three example rows with the numbers changed. **Never attach your real E-Redes file**: it contains your CPE and personal consumption data.

## Code of conduct

Be kind and respectful. Harassment of any kind is not tolerated.
