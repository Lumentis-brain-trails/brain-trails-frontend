import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { MOVED } from "./src/lib/moved";

const nextConfig: NextConfig = {
  // temporary (307): a browser must not remember them for good
  redirects: async () => MOVED.map((m) => ({ ...m, permanent: false })),
};

// Points next-intl at src/i18n/request.ts, which resolves the locale per request.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
