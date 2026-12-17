import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAircraft } from "@/context/aircraft-context";
import { useAuth } from "@/context/auth-context";
import { commitChange, loadFlights, saveFlight } from "@/services/local-records";
import { applyChange } from "@/utils/record-history";
import type { AddFlightInput, Flight } from "@/types/records";
import { formatHours, minutesBetween } from "@/utils/flight-format";
import { normalizeFlight, pilotFunctionLabel } from "@/utils/flight-record";
import { validateFlightInput } from "@/utils/flight-validation";
export type { Flight } from "@/types/records";
export { getFlightTotals } from "@/utils/flight-format";

type FlightContextValue = {
  flights: Flight[]; isLoading: boolean; error: string | null; reload: () => Promise<void>;
  addFlight: (input: AddFlightInput) => Promise<Flight>;
  updateFlight: (original: Flight, input: AddFlightInput) => Promise<Flight>;
  deleteFlight: (original: Flight) => Promise<void>;
};
const FlightContext = createContext<FlightContextValue | undefined>(undefined);

export function FlightProvider({ children }: { children: ReactNode }) {
  const owner = useAuth().session?.accountKey;
  const [stored, setStored] = useState<Flight[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { aircraft } = useAircraft();
  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try { setStored(owner ? await loadFlights(owner) : []); }
    catch { setError("Your saved flights could not be loaded. Please try again."); }
    finally { setLoading(false); }
  }, [owner]);
  useEffect(() => { void reload(); }, [reload]);
  // Older flights are filled in for the EASA columns when read; what is on the device is left untouched.
  const flights = useMemo(() => {
    const byId = new Map(aircraft.map((item) => [item.id, item]));
    return stored.map((flight) => normalizeFlight(flight, byId.get(flight.aircraftId)));
  }, [stored, aircraft]);
  const changeFlight = useCallback(async (original: Flight, after: Flight | null) => {
    if (!owner) throw new Error("Please sign in first.");
    const before = stored.find((item) => item.id === original.id);
    if (!before || before.revision !== original.revision) throw new Error("Reopen this flight before changing it.");
    await commitChange(owner, { kind: "flight", before, after, changedAt: new Date().toISOString() });
    setStored((current) => applyChange(current, original.id, after));
  }, [owner, stored]);
  const saveEntry = useCallback(async (input: AddFlightInput, original?: Flight) => {
    if (!owner) throw new Error("Please sign in before adding a flight.");
    const validationError = validateFlightInput(input, aircraft);
    if (validationError) throw new Error(validationError);
    const selected = aircraft.find((item) => item.id === input.aircraftId);
    if (!selected) throw new Error("Choose an aircraft from your saved aircrafts.");
    const durationMinutes = minutesBetween(input.blockOff, input.blockOn);
    const landingsDay = Number(input.landingsDay); const landingsNight = Number(input.landingsNight);
    const sameAircraft = original?.aircraftId === selected.id;
    const item: Flight = {
      id: original?.id ?? "flight-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10),
      createdAt: original?.createdAt ?? new Date().toISOString(),
      revision: original ? (original.revision ?? 0) + 1 : undefined,
      date: input.date, aircraftId: input.aircraftId,
      departure: input.departure.trim().toUpperCase(), destination: input.destination.trim().toUpperCase(),
      blockOff: input.blockOff.trim(), blockOn: input.blockOn.trim(),
      aircraftType: sameAircraft ? original.aircraftType : selected.makeModelVariant.replaceAll(" / ", " "),
      aircraftRegistration: sameAircraft ? original.aircraftRegistration : selected.registration,
      duration: formatHours(durationMinutes), durationMinutes,
      engine: input.operation === "MP" ? "" : input.engine, operation: input.operation,
      picName: input.picName.trim(), picCapacity: input.picCapacity, instructor: input.instructor.trim(),
      takeoffsDay: Number(input.takeoffsDay), takeoffsNight: Number(input.takeoffsNight), landingsDay, landingsNight,
      nightMinutes: input.nightMinutes, ifrMinutes: input.ifrMinutes,
      picMinutes: input.picMinutes, copilotMinutes: input.copilotMinutes, dualMinutes: input.dualMinutes, instructorMinutes: input.instructorMinutes,
      remarks: input.remarks.trim(), weather: input.weather.trim(),
      landings: String(landingsDay + landingsNight), period: input.nightMinutes * 2 > durationMinutes ? "Night" : "Day", pilotRole: pilotFunctionLabel(input),
    };
    if (original) { await changeFlight(original, item); return item; }
    try { await saveFlight(item, owner); }
    catch { throw new Error("The flight could not be saved on this device. Please try again."); }
    setStored((current) => [item, ...current]);
    return item;
  }, [aircraft, owner, changeFlight]);
  const value = useMemo(() => ({
    flights, isLoading, error, reload, addFlight: saveEntry,
    updateFlight: (original: Flight, input: AddFlightInput) => saveEntry(input, original),
    deleteFlight: (original: Flight) => changeFlight(original, null),
  }), [flights, saveEntry, changeFlight, isLoading, error, reload]);
  return <FlightContext.Provider value={value}>{children}</FlightContext.Provider>;
}
export function useFlights() {
  const context = useContext(FlightContext);
  if (!context) throw new Error("useFlights must be used within a FlightProvider");
  return context;
}
