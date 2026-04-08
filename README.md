# ART Kit Analyzer

A web-based tool that uses computer vision to analyze Antigen Rapid Test (ART) kit results from photos. Upload or capture a photo of your test kit, and the app will detect the control (C) and test (T) lines, extract color data, and determine whether the result is positive or negative.

**Disclaimer:** This tool is for informational purposes only. Always verify results visually and follow official health guidelines.

## How It Works

1. **Upload or Capture** — Take a photo of your ART kit using the camera or upload an existing image.
2. **Image Processing** — OpenCV.js (runs entirely in-browser) performs:
   - Blur detection (Laplacian variance)
   - Low contrast detection and CLAHE enhancement
   - Red/pink color masking in HSV space to identify test lines
   - Horizontal/vertical band detection via projection analysis
   - C-line and T-line identification based on position and strength
3. **Results** — The app displays:
   - An annotated image highlighting detected C and T lines
   - A cropped view of the T-line region
   - RGB and HSV hue histograms of the detected line
   - Statistics: dominant color, mean RGB, red/pink pixel percentage
   - Positive/negative status based on T-line detection

## Tech Stack

- **React 19** + **TypeScript**
- **Vite** for build tooling
- **OpenCV.js 4.9** for image processing (loaded from CDN, runs client-side)
- **Recharts** for histogram visualization

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Build

```bash
npm run build
```

Output is in `dist/`, ready for static hosting.

## Deployment

Works with any static hosting provider. For Vercel:

```bash
npm i -g vercel
vercel
```

## Limitations

- Best results with well-lit, in-focus photos of a single test kit
- Very faint T-lines may not be detected
- Processing happens entirely in the browser — no data is sent to any server
