import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { type CollectionName, loadCollection, loadSetting, saveCollection, saveSetting } from "@/services/local-records";
import type { AddEndorsementInput, AddPageCertificationInput, AddSimSessionInput, Endorsement, PageCertification, PilotDetails, SimSession } from "@/types/records";
import { parseDuration } from "@/utils/flight-format";
import { validateCertificationInput, validateEndorsementInput, validateSimSessionInput } from "@/utils/logbook-validation";

type Value = {
  simSessions: SimSession[]; endorsements: Endorsement[]; certifications: PageCertification[];
  isLoading: boolean; error: string | null; reload: () => Promise<void>;
  addSimSession: (input: AddSimSessionInput) => Promise<SimSession>;
  addEndorsement: (input: AddEndorsementInput) => Promise<Endorsement>;
  certifyPage: (input: AddPageCertificationInput) => Promise<PageCertification>;
  pilotDetails: PilotDetails;
  savePilotDetails: (details: Omit<PilotDetails, "updatedAt">) => Promise<void>;
};
export const EMPTY_PILOT_DETAILS: PilotDetails = { licenceNumber: "", addresses: [], signature: "", updatedAt: "" };
const LogbookRecordsContext = createContext<Value | undefined>(undefined);
const newId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/** FSTD sessions, countersignatures and page certifications for the signed-in pilot, kept on this device. */
export function LogbookRecordsProvider({ children }: { children: ReactNode }) {
  const owner = useAuth().session?.accountKey;
  const [simSessions, setSimSessions] = useState<SimSession[]>([]);
  const [endorsements, setEndorsements] = useState<Endorsement[]>([]);
  const [certifications, setCertifications] = useState<PageCertification[]>([]);
  const [pilotDetails, setPilotDetails] = useState<PilotDetails>(EMPTY_PILOT_DETAILS);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Latest lists, so back-to-back saves never write a stale copy over a newer one.
  const latest = useRef({ simSessions, endorsements, certifications });
  latest.current = { simSessions, endorsements, certifications };

  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [sessions, signed, certified, details] = owner
        ? await Promise.all([loadCollection<SimSession>("sim-sessions", owner), loadCollection<Endorsement>("endorsements", owner), loadCollection<PageCertification>("certifications", owner), loadSetting<PilotDetails>("pilot-details", owner)])
        : [[], [], [], null];
      setSimSessions(sessions); setEndorsements(signed); setCertifications(certified); setPilotDetails({ ...EMPTY_PILOT_DETAILS, ...details });
    } catch { setError("Your simulator sessions and signatures could not be loaded. Please try again."); }
    finally { setLoading(false); }
  }, [owner]);
  useEffect(() => { void reload(); }, [reload]);

  const append = useCallback(async <T,>(name: CollectionName, current: T[], item: T, set: (items: T[]) => void, failure: string) => {
    if (!owner) throw new Error("Please sign in first.");
    const next = [...current, item];
    try { await saveCollection(name, next, owner); }
    catch { throw new Error(failure); }
    set(next);
    return item;
  }, [owner]);

  const addSimSession = useCallback(async (input: AddSimSessionInput) => {
    const message = validateSimSessionInput(input);
    if (message) throw new Error(message);
    const item: SimSession = {
      id: newId("sim"), date: input.date, device: input.device, aircraftType: input.aircraftType.trim(), qualificationNumber: input.qualificationNumber.trim(),
      durationMinutes: parseDuration(input.duration), instructor: input.instructor.trim(), exercise: input.exercise.trim(), createdAt: new Date().toISOString(),
    };
    return append("sim-sessions", latest.current.simSessions, item, setSimSessions, "The simulator session could not be saved on this device. Please try again.");
  }, [append]);

  const addEndorsement = useCallback(async (input: AddEndorsementInput) => {
    const message = validateEndorsementInput(input);
    if (message) throw new Error(message);
    const item: Endorsement = { ...input, signerName: input.signerName.trim(), signerLicence: input.signerLicence.trim(), operator: input.operator.trim(), id: newId("endorsement"), signedAt: new Date().toISOString() };
    return append("endorsements", latest.current.endorsements, item, setEndorsements, "The countersignature could not be saved on this device. Please try again.");
  }, [append]);

  const certifyPage = useCallback(async (input: AddPageCertificationInput) => {
    const message = validateCertificationInput(input);
    if (message) throw new Error(message);
    const item: PageCertification = { ...input, pilotName: input.pilotName.trim(), id: newId("certification"), certifiedAt: new Date().toISOString() };
    return append("certifications", latest.current.certifications, item, setCertifications, "The page certification could not be saved on this device. Please try again.");
  }, [append]);

  const savePilotDetails = useCallback(async (input: Omit<PilotDetails, "updatedAt">) => {
    if (!owner) throw new Error("Please sign in first.");
    const addresses = input.addresses.map((item) => ({ address: item.address.trim(), since: item.since })).filter((item) => item.address);
    const next: PilotDetails = { licenceNumber: input.licenceNumber.trim().toUpperCase(), addresses, signature: input.signature, updatedAt: new Date().toISOString() };
    try { await saveSetting("pilot-details", next, owner); }
    catch { throw new Error("Your licence and address could not be saved on this device. Please try again."); }
    setPilotDetails(next);
  }, [owner]);

  const value = useMemo(() => ({ simSessions, endorsements, certifications, pilotDetails, isLoading, error, reload, addSimSession, addEndorsement, certifyPage, savePilotDetails }),
    [simSessions, endorsements, certifications, pilotDetails, isLoading, error, reload, addSimSession, addEndorsement, certifyPage, savePilotDetails]);
  return <LogbookRecordsContext.Provider value={value}>{children}</LogbookRecordsContext.Provider>;
}
export function useLogbookRecords() {
  const context = useContext(LogbookRecordsContext);
  if (!context) throw new Error("useLogbookRecords must be used within a LogbookRecordsProvider");
  return context;
}
