# Yuanlong Zhu · Portfolio 70

Use Node 24 or later. No package installation is needed.

- npm run dev serves the site at http://localhost:4173/
- npm run check validates geometry, preview transitions, mobile projections, assets, frame scheduling and the static build.
- Publish the contents of dist or upload the DEPLOY archive to a static host with index.html at the root. Hash URLs need no rewrites.

Content is in content-data.js. The first image is the cover and the second image opens architectural cases. Each case has a unique section and slug. The image viewer supports arrows, zoom, Escape and touch scrolling. Profile and LinkedIn are in app.js and ui-view.js.

assets/plates contains individual artworks extracted from the two supplied portfolios. The file prefix F denotes Final_Portfolio-2.pdf and 2 denotes 2024_4.pdf. Remaining digits are PDF object references. plates.js records the exported dimensions. Assets are encoded as WebP at up to 2300 by 2400 pixels.

The home scene uses Three.js with local assets. models.js draws a plain book cover and page block, four abstract volumes and two unprinted sheets. Material references from Final_Portfolio-2.pdf are the F14 foldout, F293 skyline, F307 architectural perspective and F44 cast model. Four freestanding volumes use colors sampled from these plates. The proportions are interpretive. Hover follows pointer position with damped pitch and roll. A preview lists direct project links and a gallery entry. craft.js shades these finishes, and contact-shadows.js follows each footprint. The responsive camera and poses are in camera-rig.js and scene-layout.js. The fallback uses still images. The mobile preview was tested in browser viewports, not on physical devices.
