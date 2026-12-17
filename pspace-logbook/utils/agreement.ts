// Bump the version whenever the agreement changes. Acceptance is local to one PSPACE account.
export const AGREEMENT_VERSION = "1.0";
export const AGREEMENT_SECTIONS = [
  {
    id: "responsibility",
    title: "Records and liability",
    body: "I am responsible for accurate entries, protecting this device and keeping independent copies. Logbook records stay on this device, not in my PSPACE account. Losing the device or deleting app data may erase them. Edits and deletions retain a local history. To the extent permitted by law, PSPACE is not liable for losses caused by inaccurate entries, lost device data or reliance on unaccepted records. This does not limit rights that cannot be waived.",
    check: "I accept the responsibilities and liability terms.",
  },
  {
    id: "signatures",
    title: "Drawn signatures",
    body: "I agree to use electronic signatures and authorize their storage on this device and inclusion in logbook exports. I will apply only my own signature and let each countersigner review the entry and sign personally with their consent. A drawing alone does not verify identity.",
    check: "I agree to the signature terms.",
  },
  {
    id: "recognition",
    title: "Official acceptance",
    body: "PSPACE does not guarantee that an academy or aviation authority will accept these records, signatures or PDFs. I will confirm their requirements and keep any required alternative records before relying on this app as my official logbook.",
    check: "I understand that this agreement is not official approval.",
  },
] as const;

export type Clause = (typeof AGREEMENT_SECTIONS)[number]["id"];
export type Acceptance = { version: string; acceptedAt: string; clauses: Clause[] };

export function allChecked(clauses: readonly Clause[]) {
  return AGREEMENT_SECTIONS.every(({ id }) => clauses.includes(id));
}

export function isCurrentAgreement(value: Acceptance | null): value is Acceptance {
  return value?.version === AGREEMENT_VERSION && Number.isFinite(Date.parse(value.acceptedAt))
    && Array.isArray(value.clauses) && allChecked(value.clauses);
}
