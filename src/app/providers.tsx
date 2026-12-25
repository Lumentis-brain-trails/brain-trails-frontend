"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { recordNavigation, resetNavigationHistory } from "@/lib/appHistory";
import { ToastProvider } from "@/components/Toast";

/**
 * Notes each route change the App Router makes without reloading the document, so
 * a back control can tell a visitor who has been moving around the app from one
 * who arrived on a direct link (see `@/lib/appHistory`).
 *
 * Its own component, rendering nothing: reading the pathname in `Providers` would
 * re-render the whole tree on every navigation.
 */
const WAY_IN = [
  "/login",
  "/register",
  "/pending",
  "/verify",
  "/join",
  "/forgot",
  "/reset",
];
const isWayIn = (pathname: string) => WAY_IN.includes(pathname);

function NavigationRecorder() {
  const pathname = usePathname();
  // the route the document was loaded on; comparing against it rather than
  // counting runs keeps this correct under StrictMode's double-invoked effects
  const last = useRef(pathname);
  // the browser's history moved, and the route change it brings is still to come
  const moved = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname !== last.current) moved.current = true;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (last.current === pathname) return;
    // whoever has just signed in has only the way in behind them: no place to go back to
    if (last.current && isWayIn(last.current)) resetNavigationHistory();
    else recordNavigation(moved.current);
    moved.current = false;
    last.current = pathname;
  }, [pathname]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
      })
  );
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <NavigationRecorder />
        {children}
      </ToastProvider>
    </QueryClientProvider>
  );
}
