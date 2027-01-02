// Single source for the outbound links used across components.
//
// These previously lived inline in Header, Footer and Hero, which let them
// drift: the Slack invite existed twice pointing at one workspace and once at
// another, and the GitHub org URL appeared both with and without a trailing
// slash. Shared invites in particular get rotated, and a rotation should be a
// one-line edit here rather than a hunt through the components.
//
// Not covered: the /go/* short links in vercel.json. That file is static JSON
// and cannot import, so those copies have to be updated alongside this one.
export const LINKS = {
  github: 'https://github.com/legesher',
  slack: 'https://join.slack.com/t/legesher/shared_invite/zt-370xpp6b9-LYxWVIOF7ujVH5kYnwaGbQ',
  docs: 'https://docs.legesher.io/',
  linkedin: 'https://www.linkedin.com/company/legesher',
  instagram: 'https://www.instagram.com/legesher',
  email: 'mailto:hello@legesher.com',
  // The account app's sign-up. Sign-up and sign-in live in the app, never on
  // this site; a plan button adds the plan it came from (src/lib/pricing.ts).
  appSignup: 'https://app.legesher.io/signup',
  appLogin: 'https://app.legesher.io/login',
  // My Languages on the account's profile: where a person asks for a language
  // that has no pack yet. A signed-out visitor is sent to sign in first.
  appLanguages: 'https://app.legesher.io/profile#languages',
  // The playground lives on the docs site.
  playground: 'https://docs.legesher.io/playground/',
} as const;
