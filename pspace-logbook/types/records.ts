export type LocalProfile = {
  firstName?: string;
  lastName?: string;
  role?: "student" | "instructor";
  profileImage: string | null;
  fullName: string;
  email: string;
  dateOfBirth: string;
  studentId: string;
  academy: string;
};

export type Aircraft = {
  id: string;
  revision?: number;
  registration: string;
  makeModelVariant: string;
  hours: number;
  make: string;
  model: string;
  variant: string;
  category: string;
  engineCategory: string;
  serialNumber: string;
  yearModel: string;
  homeBase: string;
  maxOccupants: string;
  fuelType: string;
  registrationDate: string;
  expiryDate: string;
  createdAt: string;
  /** Missing on aircraft saved before this field existed; treat as single-pilot. */
  pilotOperation?: PilotOperation;
  /** Preserve the defaults used to display older flights that predate per-flight engine and crew fields. */
  legacyDefaults?: { engineCategory: string; pilotOperation?: PilotOperation };
};
export type AddAircraftInput = Pick<Aircraft, "registration" | "make" | "model" | "variant"> & Partial<Pick<Aircraft, "category" | "engineCategory" | "pilotOperation" | "serialNumber" | "yearModel" | "homeBase" | "maxOccupants" | "fuelType" | "registrationDate" | "expiryDate">>;
export const ENGINE_CATEGORIES = ["Single-Engine", "Multi-Engine"] as const;
export const PILOT_OPERATIONS = ["Single-pilot", "Multi-pilot"] as const;
export type PilotOperation = (typeof PILOT_OPERATIONS)[number];
export type EngineCode = "SE" | "ME" | "";
export type OperationCode = "SP" | "MP";
export type PicCapacity = "" | "SPIC" | "PICUS";
/**
 * One flight, holding every EASA AMC1 FCL.050 column. Times are minutes.
 * `blockOff`/`blockOn` are the UTC departure and arrival times (columns 2 and 3).
 * `landings`, `period` and `pilotRole` are summaries kept for older screens; the per-column fields are the record.
 */
export type Flight = {
  id: string;
  revision?: number;
  date: string;
  aircraftId: string;
  departure: string;
  destination: string;
  aircraftType: string;
  aircraftRegistration: string;
  duration: string;
  durationMinutes: number;
  landings: string;
  instructor: string;
  period: "Day" | "Night";
  remarks: string;
  blockOff: string;
  blockOn: string;
  pilotRole: string;
  weather: string;
  createdAt: string;
  engine: EngineCode;
  operation: OperationCode;
  picName: string;
  picCapacity: PicCapacity;
  takeoffsDay: number;
  takeoffsNight: number;
  landingsDay: number;
  landingsNight: number;
  nightMinutes: number;
  ifrMinutes: number;
  picMinutes: number;
  copilotMinutes: number;
  dualMinutes: number;
  instructorMinutes: number;
};
/** Address history and licence details kept for the logbook cover pages (AMC1 FCL.050 (a)(1)). */
export type PilotAddress = { address: string; since: string };
export type PilotDetails = { licenceNumber: string; addresses: PilotAddress[]; signature: string; updatedAt: string };
export const SIM_DEVICES = ["FNPT I", "FNPT II", "FTD", "FFS", "Other"] as const;
export type SimDevice = (typeof SIM_DEVICES)[number];
/** EASA column 11: a synthetic training device (FSTD) session. */
export type SimSession = {
  id: string;
  revision?: number;
  date: string;
  device: SimDevice;
  aircraftType: string;
  qualificationNumber: string;
  durationMinutes: number;
  instructor: string;
  exercise: string;
  createdAt: string;
};
export type AddSimSessionInput = Pick<SimSession, "date" | "device" | "aircraftType" | "qualificationNumber" | "instructor" | "exercise"> & { duration: string };

export const ENDORSEMENT_KINDS = ["SPIC", "PICUS", "Skill test", "Proficiency check", "Revalidation", "Instruction"] as const;
export type EndorsementKind = (typeof ENDORSEMENT_KINDS)[number];
export const SIGNER_ROLES = ["PIC", "FI", "FE"] as const;
export type SignerRole = (typeof SIGNER_ROLES)[number];
export const OPERATION_FORMS = ["", "SP/MP", "MP only"] as const;
export type OperationForm = (typeof OPERATION_FORMS)[number];
/** Countersignature recorded in column 12 (remarks and endorsements). `signature` is SVG path data in the 320x140 signature viewBox. */
export type Endorsement = {
  id: string;
  entryId: string;
  entryRevision?: number;
  entryKind: "flight" | "sim";
  kind: EndorsementKind;
  signerRole: SignerRole;
  signerName: string;
  signerLicence: string;
  operator: string;
  operationForm: OperationForm;
  signature: string;
  signedAt: string;
};
export type AddEndorsementInput = Omit<Endorsement, "id" | "signedAt">;
export type RecordTypes = { flight: Flight; sim: SimSession; aircraft: Aircraft };
export type RecordKind = keyof RecordTypes;
export type RecordChange = {
  [K in RecordKind]: { kind: K; before: RecordTypes[K]; after: RecordTypes[K] | null; changedAt: string }
}[RecordKind];
/** Pilot's "I certify that the entries in this log are true" for one logbook page. */
export type PageCertification = {
  id: string;
  pageNumber: number;
  entryIds: string[];
  /** Earlier versions recorded only IDs, which cannot confirm the signed contents. */
  snapshot?: string;
  pilotName: string;
  signature: string;
  certifiedAt: string;
};
export type AddPageCertificationInput = Omit<PageCertification, "id" | "certifiedAt"> & { snapshot: string };
/** What the Add Flight form submits. Counts are typed text; times are resolved to minutes (NaN when unreadable). Total time comes from blockOff/blockOn. */
export type AddFlightInput = Pick<Flight, "date" | "aircraftId" | "departure" | "destination" | "blockOff" | "blockOn" | "engine" | "operation" | "picName" | "picCapacity" | "instructor" | "remarks" | "weather" | "nightMinutes" | "ifrMinutes" | "picMinutes" | "copilotMinutes" | "dualMinutes" | "instructorMinutes"> & {
  takeoffsDay: string; takeoffsNight: string; landingsDay: string; landingsNight: string;
};
