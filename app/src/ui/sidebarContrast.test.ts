// The sidebar's text must stay readable on its own background, in every state and theme (WCAG 2.2, 1.4.3: 4.5:1).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/theme.css', 'utf8');

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`${selector} is not in theme.css`);
  return css.slice(start, css.indexOf('}', start));
}

function value(source: string, property: string): string | undefined {
  return new RegExp(`(?:^|[\\s;{])${property}:\\s*([^;]+);`).exec(source)?.[1]?.trim();
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const LIGHT = block(':root');
const DARK = block("[data-mantine-color-scheme='dark']");

function resolve(theme: string, reference: string | undefined): string {
  const name = /var\((--[\w-]+)\)/.exec(reference ?? '')?.[1] ?? '';
  const hex = value(theme, name) ?? value(LIGHT, name);
  if (hex === undefined) throw new Error(`no colour for ${String(reference)}`);
  return hex;
}

describe('sidebar contrast', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('%s theme: resting, hovered, selected and unavailable items are readable', (_name, theme) => {
    const resting = block('.nav-item');
    expect(contrast(resolve(theme, value(resting, 'color')), resolve(theme, 'var(--nav-bg)'))).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrast(resolve(theme, 'var(--nav-muted)'), resolve(theme, 'var(--nav-bg)'))).toBeGreaterThanOrEqual(4.5);
    for (const selector of ['.nav-item:hover', ".nav-item[data-active='ACTIVE']"]) {
      const state = block(selector);
      const ratio = contrast(resolve(theme, value(state, 'color')), resolve(theme, value(state, 'background')));
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
});
