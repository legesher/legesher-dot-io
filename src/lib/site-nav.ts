// The site header's and footer's links, in one place, so the wide header, the
// phone menu and the footer cannot drift apart. Some of the site's own pages
// they name have not shipped (Research, the developer and team pages under
// Solutions, Blog): liveHeader() and liveFooter() leave out any link to a page
// the build does not have, so each appears when its page is built, never
// before, and a menu with no link left is not drawn.
// src/lib/site-nav.test.ts holds the built pages to these lists.
import { readdirSync } from 'node:fs';

import { LINKS } from './links';

export type NavLink = {
  href: string;
  label: string;
  // The analytics event a click reports when the build carries a PostHog key
  // (public/scripts/analytics.js); links without it report nothing.
  track?: string;
  // Drawn as a button in the header: filled in the brand coral, or outlined.
  button?: 'filled' | 'outlined';
};

// A header menu: a <details> whose summary is the label and whose panel
// lists the links.
export type HeaderMenu = { id: string; label: string; links: readonly NavLink[] };
export type HeaderItem = NavLink | HeaderMenu;

export const isMenu = (item: HeaderItem): item is HeaderMenu => 'links' in item;

// The header, left to right, before the account buttons.
export const HEADER_NAV: readonly HeaderItem[] = [
  {
    id: 'menu-products',
    label: 'Products',
    // The tools themselves, one product page each under /products/, then the
    // features overview, as in the footer's Products group.
    links: [
      { href: '/products/cli', label: 'Legesher CLI' },
      { href: '/products/api', label: 'Legesher Bridge API' },
      { href: '/products/mcp', label: 'Legesher MCP server' },
      { href: '/features', label: 'All Features' },
    ],
  },
  {
    id: 'menu-solutions',
    label: 'Solutions',
    // One page for each audience; For Education is the education page.
    links: [
      { href: '/for/developers', label: 'For developers' },
      { href: '/for/education', label: 'For Education' },
      { href: '/for/teams', label: 'For teams' },
    ],
  },
  { href: '/pricing', label: 'Pricing' },
  {
    id: 'menu-resources',
    label: 'Resources',
    // Things to read.
    links: [
      { href: LINKS.docs, label: 'Documentation', track: 'docs_visited' },
      { href: '/research', label: 'Research' },
    ],
  },
];

// Every header link before the account buttons, the ones in menus included.
export const headerLinks = (items: readonly HeaderItem[] = HEADER_NAV): NavLink[] =>
  items.flatMap((item) => (isMenu(item) ? [...item.links] : [item]));

// The account, which lives in the app: an outlined Login and a filled Get
// Started.
export const HEADER_ACCOUNT: readonly NavLink[] = [
  { href: LINKS.appLogin, label: 'Login', button: 'outlined' },
  { href: LINKS.appSignup, label: 'Get Started', button: 'filled' },
];

// A labelled run of links inside a footer group: Legal, under Support.
export type FooterSubgroup = { id: string; label: string; links: readonly NavLink[] };
export type FooterItem = NavLink | FooterSubgroup;
export type FooterGroup = { id: string; label: string; items: readonly FooterItem[] };

export const isSubgroup = (item: FooterItem): item is FooterSubgroup => 'links' in item;

// Every link in a group, the ones in its subgroups included, in order.
export const groupLinks = (group: FooterGroup): NavLink[] =>
  group.items.flatMap((item) => (isSubgroup(item) ? [...item.links] : [item]));

// The footer's groups, in the order they are drawn. Each header menu's links
// appear in the footer group of the same name, and Pricing under Solutions;
// site-nav.test.ts holds the two together.
export const FOOTER_GROUPS: readonly FooterGroup[] = [
  {
    id: 'footer-products',
    label: 'Products',
    // The tools, then the features overview, All Features.
    items: [
      { href: '/products/cli', label: 'Legesher CLI' },
      { href: '/products/api', label: 'Legesher Bridge API' },
      { href: '/products/mcp', label: 'Legesher MCP server' },
      { href: '/features', label: 'All Features' },
    ],
  },
  {
    id: 'footer-solutions',
    label: 'Solutions',
    // Who it is for, then what it costs: the plans follow the audiences.
    items: [
      { href: '/for/developers', label: 'For developers' },
      { href: '/for/education', label: 'For Education' },
      { href: '/for/teams', label: 'For teams' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    id: 'footer-resources',
    label: 'Resources',
    items: [
      { href: LINKS.playground, label: 'Playground' },
      { href: LINKS.docs, label: 'Documentation', track: 'docs_visited' },
      { href: '/research', label: 'Research' },
      { href: '/blog', label: 'Blog' },
    ],
  },
  {
    id: 'footer-support',
    label: 'Support',
    items: [
      {
        id: 'footer-legal',
        label: 'Legal',
        links: [
          { href: '/privacy', label: 'Privacy Policy' },
          { href: '/terms', label: 'Terms of Service' },
          { href: '/usage-policy', label: 'Usage Policy' },
          { href: '/cookies', label: 'Cookie Policy' },
        ],
      },
      { href: LINKS.email, label: 'Contact Us' },
    ],
  },
];

// The address each page file under src/pages answers at: a.astro and
// a/index.astro are /a, index.astro is /. Routes with a parameter ([slug])
// and endpoints (.ts) name no single page and are left out.
export function pageAddresses(files: readonly string[]): Set<string> {
  const addresses = new Set<string>();
  for (const file of files) {
    const path = file.replace(/\\/g, '/');
    if (!/\.(astro|md|mdx)$/.test(path) || path.includes('[')) continue;
    const address = '/' + path.replace(/\.(astro|md|mdx)$/, '').replace(/(^|\/)index$/, '');
    addresses.add(address.length > 1 ? address.replace(/\/$/, '') : '/');
  }
  return addresses;
}

// The site's pages as this build has them, read from src/pages (the build
// runs from the repository root).
export const builtPages = (): Set<string> =>
  pageAddresses(readdirSync('src/pages', { recursive: true, encoding: 'utf8' }));

const isOwnPage = (href: string) => href.startsWith('/') && !href.startsWith('//');
const liveIn = (pages: ReadonlySet<string>) => (link: NavLink) => !isOwnPage(link.href) || pages.has(link.href);

// The header as a build can draw it: the same rule as the footer below.
export function liveHeader(pages: ReadonlySet<string>): HeaderItem[] {
  const live = liveIn(pages);
  return HEADER_NAV.map((item) => (isMenu(item) ? { ...item, links: item.links.filter(live) } : item)).filter((item) =>
    isMenu(item) ? item.links.length > 0 : live(item),
  );
}

// The footer as a build can draw it: a link to one of the site's own pages
// stays only when that page exists; links to the docs, the app and email
// always stay. A subgroup or group left with no link is dropped.
export function liveFooter(pages: ReadonlySet<string>): FooterGroup[] {
  const live = liveIn(pages);
  return FOOTER_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .map((item) => (isSubgroup(item) ? { ...item, links: item.links.filter(live) } : item))
      .filter((item) => (isSubgroup(item) ? item.links.length > 0 : live(item))),
  })).filter((group) => group.items.length > 0);
}
