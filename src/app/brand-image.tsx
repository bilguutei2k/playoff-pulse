// Fonts for the share image: two weights of the site's own type, as TTF files because
// ImageResponse reads neither woff2 nor a variable font. They are cut from
// fonts/SchibstedGroteskFigures.woff2 (weight 800 and 500), under the same license.

import { readFile } from "node:fs/promises";
import path from "node:path";

export const BRAND_IMAGE_FONT = "Schibsted Grotesk Figures";

export async function brandFonts() {
  // Written out in full, so that the build's file tracing finds them.
  const [strong, plain] = await Promise.all([
    readFile(path.join(process.cwd(), "src/app/fonts/SchibstedGroteskFigures-ExtraBold.ttf")),
    readFile(path.join(process.cwd(), "src/app/fonts/SchibstedGroteskFigures-Medium.ttf")),
  ]);
  return [
    { name: BRAND_IMAGE_FONT, data: strong, style: "normal" as const, weight: 800 as const },
    { name: BRAND_IMAGE_FONT, data: plain, style: "normal" as const, weight: 500 as const },
  ];
}
