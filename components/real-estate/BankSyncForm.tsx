"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { checkAndSyncPlaidBankConnections, type RealEstateActionState } from "@/app/actions/real-estate";
import { Button } from "@/components/ui/button";

const idle: RealEstateActionState = { status: "idle", message: "" };

export function BankSyncForm({ propertyId, disabled = false, onResult }: {
  propertyId: string;
  disabled?: boolean;
  onResult?: (state: RealEstateActionState) => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(checkAndSyncPlaidBankConnections.bind(null, propertyId), idle);

  useEffect(() => {
    onResult?.(state);
    if (state.status === "success") router.refresh();
  }, [state, onResult, router]);

  return <form action={action}>
    <Button type="submit" variant="secondary" disabled={disabled || pending} aria-busy={pending}>
      <RefreshCw size={16} className={pending ? "motion-safe:animate-spin" : undefined}/>
      {pending ? "Checking…" : "Check & Sync"}
    </Button>
    {!onResult && state.message && <p role="status" className="mt-2 text-sm">{state.message}</p>}
  </form>;
}
