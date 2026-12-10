import { PlaidOAuthCallback } from "@/components/real-estate/PlaidOAuthCallback";

export const metadata = { title: "Bank connection" };

export const dynamic = "force-dynamic";

export default function PlaidOAuthCallbackPage() {
  return <PlaidOAuthCallback />;
}
