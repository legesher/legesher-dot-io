// For the tests of what stands on a charcoal band of keyboard keys (the band at the top of the shared footer): how
// light the ground under the words can be, and the contrast of an ink against it. The band is its colour, the keys
// picture over it at the picture's opacity, and the band's own shade over both. The keys are lighter than the band,
// so the words are held to the lightest point: the lightest colour in the picture, where the shade is thinnest.

export type Rgb = [number, number, number];

/** WCAG relative luminance of a colour. */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two colours. */
export function contrast(one: Rgb, other: Rgb): number {
  const [high, low] = [luminance(one), luminance(other)].sort((a, b) => b - a) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** One colour drawn over another at an opacity from 0 to 1. */
export function over(top: Rgb, under: Rgb, opacity: number): Rgb {
  return top.map((channel, at) => channel * opacity + under[at]! * (1 - opacity)) as Rgb;
}

/** Every value a stylesheet gives a token written as three numbers, in file order. */
export function tokenValues(css: string, token: string): Rgb[] {
  return [...css.matchAll(new RegExp(`--${token}:\\s*(\\d+) (\\d+) (\\d+);`, 'g'))].map((match) => match.slice(1, 4).map(Number) as Rgb);
}

/** Every colour an SVG fills or strokes with, from its hex values (three or six digits). */
export function svgColours(svg: string): Rgb[] {
  return [...svg.matchAll(/\b(?:fill|stroke)=['"]#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})['"]/g)].map((match) => {
    const hex = match[1]!.length === 3 ? [...match[1]!].map((digit) => digit + digit).join('') : match[1]!;
    return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
  });
}

/** The lightest the ground of a band of keys can be: the lightest key colour at the picture's opacity, under the thinnest shade. */
export function lightestGround(band: Rgb, keys: Rgb[], pictureOpacity: number, thinnestShade: number): Rgb {
  const lightest = keys.reduce((best, colour) => (luminance(colour) > luminance(best) ? colour : best), band);
  return over(band, over(lightest, band, pictureOpacity), thinnestShade);
}
