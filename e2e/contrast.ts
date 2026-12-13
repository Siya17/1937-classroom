import { expect, type Locator } from "@playwright/test";

// These panels use solid colours. Resolve the background behind nested text
// so a gold label accidentally inherited on pale paper fails this check.
export async function checkContrast(items: Locator) {
  const samples = await items.evaluateAll((elements) => {
    function luminance(rgb: string) {
      const [r, g, b] = rgb
        .match(/\d+/g)!
        .slice(0, 3)
        .map((n) => {
          const v = Number(n) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return elements.map((el) => {
      let surface = el;
      while (
        getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)" &&
        surface.parentElement
      )
        surface = surface.parentElement;
      const a = luminance(getComputedStyle(el).color);
      const b = luminance(getComputedStyle(surface).backgroundColor);
      return {
        text: el.textContent,
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      };
    });
  });
  expect(samples.length).toBeGreaterThan(0);
  for (const sample of samples)
    expect(sample.ratio, sample.text ?? "").toBeGreaterThanOrEqual(4.5);
}
