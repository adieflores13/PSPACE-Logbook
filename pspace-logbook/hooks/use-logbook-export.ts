import { useMemo, useRef, useState } from "react";
import { useAircraft } from "@/context/aircraft-context";
import { useFlights } from "@/context/flight-context";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useProfile } from "@/context/profile-context";
import { shareLogbookPdf } from "@/services/logbook-pdf";
import { buildLogbookRows, paginate } from "@/utils/logbook-table";

/** The pilot's whole logbook as EASA pages, and an action that exports it as a PDF. */
export function useLogbookExport() {
  const { flights } = useFlights();
  const { aircraft } = useAircraft();
  const { profile } = useProfile();
  const { simSessions, endorsements, certifications, pilotDetails } = useLogbookRecords();
  const pages = useMemo(() => paginate(buildLogbookRows(flights, simSessions, aircraft)), [flights, simSessions, aircraft]);
  const pilotName = profile.fullName || [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const [exporting, setExporting] = useState(false);
  const busy = useRef(false);
  const [exportError, setExportError] = useState("");
  async function exportPdf() {
    if (busy.current) return;
    busy.current = true; setExporting(true); setExportError("");
    try { await shareLogbookPdf({ pilotName, licenceNumber: pilotDetails.licenceNumber, address: pilotDetails.addresses[pilotDetails.addresses.length - 1]?.address ?? "", pages, endorsements, certifications }); }
    catch (cause) { setExportError(cause instanceof Error ? cause.message : "Unable to export the logbook."); }
    finally { busy.current = false; setExporting(false); }
  }
  return { pages, pilotName, exporting, exportError, exportPdf };
}
