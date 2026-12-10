"use client";

import type { ReactNode } from "react";
import { loginToAssetBoard } from "./actions";

export function LoginForm({ children }: { children: ReactNode }) {
  return (
    <form action={loginToAssetBoard} onSubmit={event => {
      event.currentTarget.querySelector<HTMLInputElement>('input[type="password"]:focus')?.blur();
    }}>
      {children}
    </form>
  );
}
