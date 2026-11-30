"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "@/hooks/useAuth";
import { AuthDialogProvider } from "@/hooks/useAuthDialog";
import { LiveMatchesProvider } from "@/hooks/useLiveMatches";
import { PredictionSlipProvider } from "@/hooks/usePredictionSlip";
import { PredictionsProvider } from "@/hooks/usePredictions";
import { ToastProvider } from "@/hooks/useToast";
import { WalletProvider } from "@/hooks/useWallet";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <WalletProvider>
          <PredictionsProvider>
            <LiveMatchesProvider>
              <PredictionSlipProvider>
                <AuthDialogProvider>{children}</AuthDialogProvider>
              </PredictionSlipProvider>
            </LiveMatchesProvider>
          </PredictionsProvider>
        </WalletProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
