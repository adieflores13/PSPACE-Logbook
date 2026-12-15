import type { AddEndorsementInput, AddPageCertificationInput, AddSimSessionInput } from "@/types/records";
import { isValidDate, parseDuration } from "@/utils/flight-format";

/** A signature needs at least one drawn stroke, not just a tap. */
export function hasSignature(path: string): boolean {
  return /L/.test(path);
}

export function validateSimSessionInput(input: AddSimSessionInput): string | null {
  if (!isValidDate(input.date)) return "Enter a valid session date.";
  // AMC1 FCL.050 (i)(9)(i): FFS and FTD entries need the aircraft type and the device qualification number.
  if ((input.device === "FFS" || input.device === "FTD") && (!input.aircraftType.trim() || !input.qualificationNumber.trim())) return "Enter the aircraft type and qualification number for an FFS or FTD session.";
  if (input.device === "Other" && !input.aircraftType.trim()) return "Describe the training device in Aircraft type.";
  const minutes = parseDuration(input.duration);
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) return "Enter a session time between 1 minute and 24 hours.";
  return null;
}

export function validateEndorsementInput(input: AddEndorsementInput): string | null {
  if (!input.entryId) return "Choose the logbook entry to countersign.";
  if (!input.signerName.trim()) return `Enter the name of the ${input.signerRole}.`;
  if (!hasSignature(input.signature)) return "Ask the signer to sign in the box.";
  return null;
}

export function validateCertificationInput(input: AddPageCertificationInput): string | null {
  if (!input.entryIds.length) return "This page has no entries to certify.";
  if (!input.pilotName.trim()) return "Enter your name as it appears on your licence.";
  if (!hasSignature(input.signature)) return "Sign in the box to certify this page.";
  return null;
}
