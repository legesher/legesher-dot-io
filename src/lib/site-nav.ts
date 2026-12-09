// The site header's and footer's links, in one place, so the wide header, the
// phone menu and the footer cannot drift apart. Each list holds only pages that
// are live: a page joins its list when it ships, never before.
// src/lib/site-nav.test.ts holds the built pages to these lists.
import { LINKS } from './links';

export type NavLink = {
  href: string;
  label: string;
  // The analytics event a click reports when the build carries a PostHog key
  // (public/scripts/analytics.js); links without it report nothing.
  track?: string;
  // Drawn as the header's one outlined button.
  primary?: boolean;
};

// The header's Products menu.
export const PRODUCTS: readonly NavLink[] = [{ href: '/legesher-for-education', label: 'Education' }];

// The header's plain links, after the Products menu.
export const HEADER_LINKS: readonly NavLink[] = [
  { href: '/pricing', label: 'Pricing' },
  { href: LINKS.docs, label: 'Docs', track: 'docs_visited' },
];

// The account, which lives in the app.
export const HEADER_ACCOUNT: readonly NavLink[] = [
  { href: LINKS.appLogin, label: 'Sign in' },
  { href: LINKS.appSignup, label: 'Create an account', primary: true },
];

export type FooterGroup = { id: string; label: string; links: readonly NavLink[] };

// The footer's groups. Pricing is linked from the header only.
export const FOOTER_GROUPS: readonly FooterGroup[] = [
  {
    id: 'footer-products',
    label: 'Products',
    links: [
      { href: '/legesher-for-education', label: 'Education' },
      { href: LINKS.playground, label: 'Playground' },
    ],
  },
  { id: 'footer-company', label: 'Company', links: [{ href: LINKS.email, label: 'Contact' }] },
  {
    id: 'footer-terms',
    label: 'Terms and policies',
    links: [
      { href: '/privacy', label: 'Privacy Policy' },
      { href: '/terms', label: 'Terms of Service' },
      { href: '/usage-policy', label: 'Usage Policy' },
      { href: '/cookies', label: 'Cookie Policy' },
    ],
  },
];
