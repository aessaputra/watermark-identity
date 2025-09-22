# Watermark Identity

Watermark Identity is a single-page, client-side tool for adding text watermarks to sensitive identity photos (e.g., passports, ID cards, licenses) without ever leaving your device. The app runs entirely in the browser, keeps every pixel local, and outputs compact JPEGs capped at 1 MB.

## Highlights

- **Private by design** – no servers, no uploads, no accounts.
- **Responsive layout** – the preview panel sits up top on mobile for quick access, while desktop users get a two-column workspace.
- **Fine-grained controls** – adjust font, size, color, position, rotation, and opacity with synchronized sliders and numeric inputs.
- **Smart presets** – optional auto-watermark inserts today’s date and recommended styling in one click.
- **Drag-and-drop preview** – enhanced drop zone with hover feedback, quick “Change Image” shortcut, and live file status.
- **Export guardrail** – final watermarked image is optimized so the download never exceeds 1 MB.

## Getting Started

1. Clone or download this repository.
2. Open `index.html` in your preferred browser (no build step required).
3. Drag an image into the preview area or click **Choose Image**.
4. Tweak watermark settings, optionally enable **Automatic watermark**, and preview the result.
5. Hit **Download** to save the processed JPEG locally.

> **Tip:** Use watermark text that states the intended purpose (e.g., “Verification for Bank X – 2025-03-10”) to discourage misuse of your ID.

## Project Structure

```
.
├── index.html    # Markup + handcrafted styles for the UI/workspace
├── watermark.js  # Client-side logic for image loading, editing, and export
└── LICENSE       # MIT license
```

## Browser Support

The tool targets modern browsers with canvas, FileReader, and `toBlob` support. For older browsers lacking `canvas.toBlob`, a fallback ensures downloads still work.

## License

Distributed under the [MIT License](./LICENSE). Feel free to fork, customize, or embed the tool as long as you keep the license intact.
