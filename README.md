# You Are My Sunflower — 3D Nightscape

Two 3D sunflowers composed of colorful words saying *"You are my sunflower"* across 54 world languages, turning to face each other under a twinkling black nightscape.

## Local Development

```bash
npm install
npm run dev -- --host
```

Open the Network URL on your phone to test real mobile GPU performance.

## Production Build

```bash
npm run build
npm run preview
```

## GitHub Pages Deployment

1. Push this repository to GitHub (`main` branch).
2. Go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` builds `dist/` and deploys automatically.
