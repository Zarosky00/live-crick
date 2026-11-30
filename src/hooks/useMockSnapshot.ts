"use client";

import { useSyncExternalStore } from "react";
import { mockStore, type MockSnapshot } from "@/lib/mock/store";

/** Subscribes to the in-browser mock game store (mock mode only). */
export function useMockSnapshot(): MockSnapshot {
  return useSyncExternalStore(mockStore.subscribe, mockStore.getSnapshot, mockStore.getServerSnapshot);
}
