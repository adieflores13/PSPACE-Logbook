import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AddAircraftInput, Aircraft } from "@/types/records";
import { commitChange, loadAircraft, saveAircraft } from "@/services/local-records";
import { applyChange } from "@/utils/record-history";
import { validateAircraftInput } from "@/utils/aircraft-details";
import { useAuth } from "@/context/auth-context";
export type { Aircraft, AddAircraftInput } from "@/types/records";

type AircraftContextValue = {
  aircraft: Aircraft[];
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addAircraft: (input: AddAircraftInput) => Promise<Aircraft>;
  updateAircraft: (original: Aircraft, input: AddAircraftInput) => Promise<Aircraft>;
  deleteAircraft: (original: Aircraft) => Promise<void>;
};
const AircraftContext = createContext<AircraftContextValue | undefined>(undefined);

export function AircraftProvider({ children }: { children: ReactNode }) {
  const owner = useAuth().session?.accountKey;
  const [aircraft, setAircraft] = useState<Aircraft[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setAircraft(owner ? await loadAircraft(owner) : []); }
    catch { setError("Your saved aircraft could not be loaded. Please try again."); }
    finally { setLoading(false); }
  }, [owner]);
  useEffect(() => { void reload(); }, [reload]);

  const changeAircraft = useCallback(async (before: Aircraft, after: Aircraft | null) => {
    if (!owner) throw new Error("Please sign in first.");
    await commitChange(owner, { kind: "aircraft", before, after, changedAt: new Date().toISOString() });
    setAircraft((current) => applyChange(current, before.id, after));
  }, [owner]);
  const saveEntry = useCallback(async (input: AddAircraftInput, original?: Aircraft) => {
    if (!owner) throw new Error("Please sign in before adding an aircraft.");
    const registration = input.registration.trim().toUpperCase();
    const errors = validateAircraftInput(input, aircraft.filter((item) => item.id !== original?.id));
    if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
    const make = input.make.trim(); const model = input.model.trim(); const variant = input.variant.trim();
    const item: Aircraft = {
      legacyDefaults: original && (original.legacyDefaults ?? { engineCategory: original.engineCategory, pilotOperation: original.pilotOperation }),
      id: original?.id ?? "aircraft-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10), registration, make, model, variant,
      revision: original ? (original.revision ?? 0) + 1 : undefined,
      makeModelVariant: [make, model, variant].filter(Boolean).join(" / "), hours: original?.hours ?? 0,
      category: input.category?.trim() ?? "", engineCategory: input.engineCategory?.trim() ?? "", pilotOperation: input.pilotOperation ?? "Single-pilot",
      serialNumber: input.serialNumber?.trim() ?? "", yearModel: input.yearModel?.trim() ?? "",
      homeBase: input.homeBase?.trim() ?? "", maxOccupants: input.maxOccupants?.trim() ?? "", fuelType: input.fuelType?.trim() ?? "",
      registrationDate: input.registrationDate?.trim() ?? "", expiryDate: input.expiryDate?.trim() ?? "", createdAt: original?.createdAt ?? new Date().toISOString(),
    };
    if (original) { await changeAircraft(original, item); return item; }
    try { await saveAircraft(item, owner); }
    catch { throw new Error("The aircraft could not be saved. Check the registration and try again."); }
    setAircraft((current) => [item, ...current]);
    return item;
  }, [aircraft, owner, changeAircraft]);
  const value = useMemo(() => ({
    aircraft, isLoading, error, reload, addAircraft: saveEntry,
    updateAircraft: (original: Aircraft, input: AddAircraftInput) => saveEntry(input, original),
    deleteAircraft: (original: Aircraft) => changeAircraft(original, null),
  }), [aircraft, saveEntry, changeAircraft, isLoading, error, reload]);
  return <AircraftContext.Provider value={value}>{children}</AircraftContext.Provider>;
}
export function useAircraft() {
  const context = useContext(AircraftContext);
  if (!context) throw new Error("useAircraft must be used within an AircraftProvider");
  return context;
}
