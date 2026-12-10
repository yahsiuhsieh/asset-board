"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import portfolio from "@/components/real-estate/portfolio.module.css";
import { RealEstatePortfolioNav } from "@/components/real-estate/RealEstatePortfolioNav";
import { cn } from "@/lib/utils";

function PortfolioNavigation({ pathname }: { pathname: string }) {
  const params = useSearchParams();
  const year = params.get(pathname === "/real-estate/annual-report" ? "year" : "annualReportYear");
  return <RealEstatePortfolioNav pathname={pathname} reportYear={year} />;
}

type Theme = "light" | "dark";

const themeStorageKey = "assetboard-theme";

function getSystemTheme(): Theme {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }

  return "light";
}

function getStoredTheme(): Theme | null {
  if (typeof window === "undefined") {
    return null;
  }

  const storedTheme = localStorage.getItem(themeStorageKey);

  return storedTheme === "light" || storedTheme === "dark" ? storedTheme : null;
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.remove("light", "dark");
  document.documentElement.classList.add(theme);
  document.documentElement.style.colorScheme = theme;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === "/login";
  const wasLogin = useRef(isLogin);

  useLayoutEffect(() => {
    const leavingLogin = wasLogin.current && !isLogin;
    wasLogin.current = isLogin;
    if (!leavingLogin || window.location.hash) return;

    // Run after Next.js applies its own route focus and scroll behavior.
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
    return () => window.cancelAnimationFrame(frame);
  }, [isLogin]);

  if (isLogin) {
    return <>{children}</>;
  }

  return <AuthenticatedAppShell pathname={pathname}>{children}</AuthenticatedAppShell>;
}

function AuthenticatedAppShell({
  children,
  pathname
}: {
  children: ReactNode;
  pathname: string;
}) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const initialTheme = getStoredTheme() ?? getSystemTheme();
    setTheme(initialTheme);
    applyTheme(initialTheme);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      if (getStoredTheme()) {
        return;
      }

      const nextTheme = event.matches ? "dark" : "light";
      setTheme(nextTheme);
      applyTheme(nextTheme);
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);

    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";

    setTheme(nextTheme);
    applyTheme(nextTheme);
    localStorage.setItem(themeStorageKey, nextTheme);
  }

  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeLabel = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const inset = pathname === "/real-estate/plaid/oauth";

  return (
    <div className={portfolio.shell}>
      <header className={cn(portfolio.header, "print:hidden")}>
        <Link className={portfolio.brand} href="/">
          <Image src="/icon.png" alt="" width={36} height={36} className="shrink-0" />
          AssetBoard
        </Link>
        <Suspense fallback={<RealEstatePortfolioNav pathname={pathname} />}>
          <PortfolioNavigation pathname={pathname} />
        </Suspense>
        <button className="inline-flex items-center justify-center border border-border" type="button"
          aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
          <ThemeIcon size={17} aria-hidden="true" />
        </button>
      </header>
      <main className={cn("min-w-0", inset && "mx-auto max-w-[92rem] px-4 py-5 md:px-6")}>{children}</main>
    </div>
  );
}
