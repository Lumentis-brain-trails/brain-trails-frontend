/**
 * Addresses that moved (plan V6, sprint 3: `/my` became part of the app). `next.config.ts`
 * redirects each one, query string included, because emails and bookmarks still hold
 * them; nothing in the app links to them (`moved.test.ts`).
 */
export const MOVED: readonly { source: string; destination: string }[] = [
  { source: "/my", destination: "/today" },
  { source: "/my/today", destination: "/today/session" },
  { source: "/my/account", destination: "/account" },
  { source: "/my/exercises/:slug", destination: "/exercises/:slug" },
  { source: "/my/run/:assignment", destination: "/today/run/:assignment" },
  {
    source: "/my/results/:recording",
    destination: "/today/results/:recording",
  },
];
