import { cookies } from "next/headers";
import Image from "next/image";
import { redirect } from "next/navigation";

import {
  getSafeSiteAuthRedirectPath,
  isSitePasswordConfigured,
  SITE_AUTH_COOKIE_NAME,
  verifySiteAuthCookie
} from "@/lib/site-auth";

import portfolio from "@/components/real-estate/portfolio.module.css";
import { LoginForm } from "./LoginForm";
import styles from "./login.module.css";

export const metadata = { title: "Sign in" };

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams?: Promise<{
    config?: string | string[];
    error?: string | string[];
    next?: string | string[];
  }>;
}

function getSearchParamValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const resolvedSearchParams = await searchParams;
  const nextPath = getSafeSiteAuthRedirectPath(
    getSearchParamValue(resolvedSearchParams?.next)
  );
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(SITE_AUTH_COOKIE_NAME)?.value;

  if (await verifySiteAuthCookie(cookieValue)) {
    redirect(nextPath);
  }

  const hasError = getSearchParamValue(resolvedSearchParams?.error) === "1";
  const isMissingConfig =
    getSearchParamValue(resolvedSearchParams?.config) === "missing" ||
    !isSitePasswordConfigured();

  const invalidPassword = hasError && !isMissingConfig;

  return (
    <main className={`${portfolio.shell} ${styles.page}`}>
      <section className={styles.panel} aria-labelledby="login-title">
        <div className={styles.brand}>
          <Image alt="" height={36} width={36} priority src="/icon.png" />
          <span>AssetBoard</span>
        </div>
        <h1 id="login-title">Sign in</h1>
        <LoginForm>
          <input name="next" type="hidden" value={nextPath} />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={invalidPassword || undefined}
            aria-describedby={invalidPassword || isMissingConfig ? "login-message" : undefined}
          />
          {isMissingConfig || invalidPassword ? (
            <p id="login-message" role="alert" className={isMissingConfig ? styles.notice : styles.error}>
              {isMissingConfig ? "Site password is not configured." : "Password is incorrect."}
            </p>
          ) : null}
          <button type="submit" disabled={isMissingConfig}>Sign in</button>
        </LoginForm>
      </section>
    </main>
  );
}
