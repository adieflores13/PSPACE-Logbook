/* global __dirname */
const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function loadSource(path, dependencies = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(readFileSync(resolve(__dirname, "..", path), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { module, exports: module.exports, require: (name) => dependencies[name] ?? require(name) });
  return module.exports;
}

const formats = loadSource("utils/flight-format.ts");

test("flight durations preserve minute precision for decimal hours and HH:MM", () => {
  assert.equal(formats.parseDuration("1.5"), 90);
  assert.equal(formats.parseDuration("01:30"), 90);
  assert.equal(formats.parseDuration("0,25"), 15);
  assert.equal(formats.parseDuration("1.02"), 61);
  assert.ok(Number.isNaN(formats.parseDuration("01:60")));
  assert.ok(Number.isNaN(formats.parseDuration("-1")));
  assert.ok(Number.isNaN(formats.parseDuration("")));
  assert.equal(formats.formatHours(90), "1.5");
  assert.equal(formats.formatHours(600), "10");
  assert.equal(formats.formatDuration(90), "1h 30m");
});

test("invalid calendar dates cannot roll over silently", () => {
  assert.equal(formats.isValidDate("2024-02-29"), true);
  assert.equal(formats.isValidDate("2025-02-29"), false);
  assert.equal(formats.isValidDate("2026-04-31"), false);
  assert.equal(formats.isValidDate("2026-13-01"), false);
});

test("flight time runs from UTC departure to arrival, including past midnight", () => {
  assert.equal(formats.minutesBetween("08:15", "09:45"), 90);
  assert.equal(formats.minutesBetween("2330", "0110"), 100);
  assert.equal(formats.minutesBetween("08:00", "08:00"), 0);
  assert.ok(Number.isNaN(formats.minutesBetween("25:00", "09:00")));
  assert.equal(formats.parseOptionalDuration(""), 0);
  assert.equal(formats.parseOptionalDuration("0:45"), 45);
  assert.equal(formats.formatClockDuration(125), "2:05");
});

test("flight review enforces the EASA columns before saving", () => {
  const { validateFlightInput } = loadSource("utils/flight-validation.ts", { "@/utils/flight-format": formats });
  const aircraft = [{ id: "saved-aircraft" }];
  const valid = { aircraftId: "saved-aircraft", date: "2026-11-03", departure: "RPLL", destination: "RPLC", blockOff: "08:15", blockOn: "09:45", engine: "SE", operation: "SP", picName: "SELF", picCapacity: "", instructor: "", remarks: "", weather: "",
    takeoffsDay: "1", takeoffsNight: "0", landingsDay: "1", landingsNight: "0", nightMinutes: 0, ifrMinutes: 0, picMinutes: 90, copilotMinutes: 0, dualMinutes: 0, instructorMinutes: 0 };
  assert.equal(validateFlightInput(valid, aircraft), null);
  assert.ok(validateFlightInput({ ...valid, aircraftId: "missing" }, aircraft));
  assert.ok(validateFlightInput({ ...valid, destination: " " }, aircraft));
  assert.ok(validateFlightInput({ ...valid, blockOn: "" }, aircraft), "times are required");
  assert.ok(validateFlightInput({ ...valid, blockOff: "25:30" }, aircraft));
  assert.ok(validateFlightInput({ ...valid, blockOn: "08:15" }, aircraft), "zero-length flight");
  assert.ok(validateFlightInput({ ...valid, engine: "" }, aircraft), "single-pilot needs SE or ME");
  assert.equal(validateFlightInput({ ...valid, engine: "", operation: "MP", picMinutes: 0, copilotMinutes: 90 }, aircraft), null);
  assert.ok(validateFlightInput({ ...valid, picName: " " }, aircraft));
  assert.ok(validateFlightInput({ ...valid, landingsDay: "1.5" }, aircraft));
  assert.ok(validateFlightInput({ ...valid, nightMinutes: 91 }, aircraft), "night longer than flight");
  assert.ok(validateFlightInput({ ...valid, ifrMinutes: Number.NaN }, aircraft));
  assert.ok(validateFlightInput({ ...valid, picMinutes: 0 }, aircraft), "a pilot function is required");
  assert.ok(validateFlightInput({ ...valid, picMinutes: 60, dualMinutes: 60 }, aircraft), "functions cannot exceed total");
  assert.ok(validateFlightInput({ ...valid, picMinutes: 30, dualMinutes: 60, instructorMinutes: 45 }, aircraft), "instructor time is also PIC");
  assert.ok(validateFlightInput({ ...valid, picMinutes: 0, dualMinutes: 90, picCapacity: "SPIC" }, aircraft));
});

test("flights saved before the EASA columns are filled in from what they recorded", () => {
  const record = loadSource("utils/flight-record.ts");
  const legacy = { id: "old", date: "2025-01-02", aircraftId: "a", durationMinutes: 75, landings: "3", period: "Night", pilotRole: "Dual", instructor: "Capt. Cruz" };
  const flight = record.normalizeFlight(legacy, { engineCategory: "Multi-Engine", pilotOperation: undefined });
  assert.equal(flight.landingsNight, 3); assert.equal(flight.landingsDay, 0); assert.equal(flight.takeoffsDay, 0);
  assert.equal(flight.nightMinutes, 75); assert.equal(flight.dualMinutes, 75); assert.equal(flight.picMinutes, 0);
  assert.equal(flight.picName, "Capt. Cruz"); assert.equal(flight.engine, "ME"); assert.equal(flight.operation, "SP");
  const revised = { engineCategory: "Single-Engine", pilotOperation: "Multi-pilot", legacyDefaults: { engineCategory: "Multi-Engine" } };
  const unchanged = record.normalizeFlight(legacy, revised);
  assert.equal(unchanged.engine, "ME");
  assert.equal(unchanged.operation, "SP");
  assert.equal(record.engineFromAircraft(revised), "SE", "new flights use the latest aircraft defaults");
  assert.equal(record.operationFromAircraft(revised), "MP");
  const instructing = record.normalizeFlight({ ...legacy, pilotRole: "Instructor", period: "Day" });
  assert.equal(instructing.picMinutes, 75); assert.equal(instructing.instructorMinutes, 75); assert.equal(instructing.picName, "SELF"); assert.equal(instructing.engine, "");
  const current = record.normalizeFlight({ ...legacy, nightMinutes: 20, landingsDay: 1, landingsNight: 1, picMinutes: 75, dualMinutes: 0, copilotMinutes: 0, instructorMinutes: 0, picCapacity: "SPIC", engine: "SE" });
  assert.equal(current.nightMinutes, 20, "new records are not overwritten");
  assert.equal(current.landings, "2"); assert.equal(current.period, "Day"); assert.equal(current.pilotRole, "SPIC");
  assert.equal(record.engineFromAircraft({ engineCategory: "Jet" }), "");
  assert.equal(record.operationFromAircraft({ pilotOperation: "Multi-pilot" }), "MP");
});

test("logbook totals use saved minutes and distinguish Day and Night", () => {
  const totals = formats.getFlightTotals([
    { durationMinutes: 90, period: "Day", landings: "3" },
    { durationMinutes: 45, period: "Night", landings: "2" },
    { durationMinutes: 61, period: "Day", landings: "1" },
  ]);
  assert.equal(totals.minutes, 196);
  assert.equal(totals.dayMinutes, 151);
  assert.equal(totals.nightMinutes, 45);
  assert.equal(totals.landings, 6);
  assert.equal(formats.getFlightTotals([]).minutes, 0);
});

test("aircraft must be single- or multi-engine so flights can be logged as SE or ME", () => {
  const helpers = loadSource("utils/aircraft-details.ts", { "@/utils/flight-format": formats });
  const input = { registration: "RP-C1", make: "Cessna", model: "172S", variant: "" };
  assert.ok(helpers.validateAircraftInput(input, []).engineCategory);
  assert.ok(helpers.validateAircraftInput({ ...input, engineCategory: "Jet" }, []).engineCategory);
  assert.equal(helpers.validateAircraftInput({ ...input, engineCategory: "Single-Engine" }, []).engineCategory, undefined);
});

test("aircraft details resolve exact IDs and PDF output escapes entered values", () => {
  const helpers = loadSource("utils/aircraft-details.ts", { "@/utils/flight-format": formats });
  const aircraft = { id: "aircraft-1", registration: "QA123", make: "<script>bad()</script>", model: '172S & "Skyhawk"', variant: "" };
  assert.equal(helpers.findAircraft([aircraft], { id: "missing" }), undefined);
  assert.equal(helpers.findAircraft([aircraft], { registration: "QA123" }).id, "aircraft-1");
  assert.equal(helpers.getAircraftDetails(aircraft).find((row) => row.label === "Serial Number").value, "Not provided");
  const pdf = loadSource("services/aircraft-pdf.ts", {
    "@/utils/aircraft-details": helpers,
    "expo-print": {}, "expo-sharing": {}, "expo-file-system": {}, "react-native": { Platform: { OS: "ios" } },
  });
  const html = pdf.buildAircraftPdfHtml(aircraft, [
    { aircraftId: "aircraft-1", durationMinutes: 90 }, { aircraftId: "different-aircraft", durationMinutes: 600 },
  ]);
  assert.ok(html.includes("&lt;script&gt;bad()&lt;/script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&amp; &quot;Skyhawk&quot;"));
  assert.ok(html.includes("1.50 h (90 minutes)"));
  assert.ok(html.includes("Not provided"));
});

const flightRecord = () => loadSource("utils/flight-record.ts");
const signature = loadSource("utils/signature.ts");
const logbookTable = () => loadSource("utils/logbook-table.ts", { "@/utils/flight-record": flightRecord(), "@/utils/signature": signature });

test("signatures accept multiple strokes, not taps, invalid coordinates or markup", () => {
  const ink = "M12 20 L20 30 M42 4 L100 57";
  assert.equal(signature.hasSignature(ink), true);
  assert.equal(signature.undoStroke(ink), "M12 20 L20 30");
  assert.equal(signature.undoStroke(signature.undoStroke(ink)), "");
  for (const invalid of [null, "", "M1 1", "M1 1 L1 1", "M20 90 M90 20", "L10 10", "M1 1 L321 2", "M1 1 L1 141", ink + '"/><script>']) {
    assert.equal(signature.hasSignature(invalid), false);
  }
});

test("logbook table maps flights and FSTD sessions to EASA columns with running page totals", () => {
  const table = logbookTable();
  const record = flightRecord();
  const aircraft = [{ id: "sep", engineCategory: "Single-Engine" }, { id: "mep", engineCategory: "Multi-Engine" }];
  // Legacy-shaped flights, filled in the way the flight context does when it loads them.
  const flight = (id, date, extra) => { const raw = { id, date, createdAt: `${date}T10:00:00Z`, aircraftId: "sep", departure: "RPLL", destination: "RPLC", blockOff: "08:00", blockOn: "09:30", aircraftType: "Cessna 172S", aircraftRegistration: "RP-C1", durationMinutes: 90, landings: "2", period: "Day", pilotRole: "Dual", instructor: "Capt. Cruz", remarks: "", ...extra }; return record.normalizeFlight(raw, aircraft.find((item) => item.id === raw.aircraftId)); };
  const flights = [
    flight("f2", "2026-03-02", { aircraftId: "mep", period: "Night", pilotRole: "PIC", landings: "1" }),
    flight("f1", "2026-03-01", {}),
    flight("f3", "2026-03-03", { pilotRole: "Instructor", durationMinutes: 60 }),
  ];
  const sims = [{ id: "s1", date: "2026-03-02", createdAt: "2026-03-02T15:00:00Z", device: "FFS", aircraftType: "B747-400", qualificationNumber: "Q1234", durationMinutes: 250, instructor: "", exercise: "Revalidation proficiency check" }];
  const rows = table.buildLogbookRows(flights, sims, aircraft);
  assert.deepEqual([...rows.map((row) => row.id)], ["f1", "f2", "s1", "f3"]);
  const [dual, night, sim, instructing] = rows;
  assert.equal(dual.se, 90); assert.equal(dual.dual, 90); assert.equal(dual.picName, "Capt. Cruz"); assert.equal(dual.landingsDay, 2);
  assert.equal(night.me, 90); assert.equal(night.night, 90); assert.equal(night.pic, 90); assert.equal(night.picName, "SELF"); assert.equal(night.landingsNight, 1);
  assert.equal(sim.total, 0); assert.equal(sim.simTime, 250); assert.equal(sim.simType, "B747-400 FFS (Q1234)");
  assert.equal(instructing.pic, 60); assert.equal(instructing.instructor, 60);
  assert.equal(table.formatHM(250), "4:10"); assert.equal(table.formatHM(0), ""); assert.equal(table.formatLogDate("2026-03-02"), "02/03/26");

  const pages = table.paginate(rows, 3);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].thisPage.total, 180); assert.equal(pages[0].thisPage.simTime, 250);
  assert.equal(pages[1].previous.total, 180); assert.equal(pages[1].total.total, 240); assert.equal(pages[1].total.pic, 150);

  const cert = { id: "c", pageNumber: 1, entryIds: ["f1", "f2", "s1"], pilotName: "P", signature: "M1 1 L2 2", certifiedAt: "2026-03-04T00:00:00Z", snapshot: table.pageSnapshot(pages[0], []) };
  assert.equal(table.pageCertification(pages[0], [cert], []).status, "certified");
  const sameCells = table.paginate([{ ...rows[0], revision: 1 }, ...rows.slice(1)], 3);
  assert.equal(table.pageCertification(sameCells[0], [cert], []).status, "changed", "a revised record cannot reuse an earlier signature");
  assert.equal(table.pageCertification(pages[0], [{ ...cert, snapshot: undefined }], []).status, "changed");
  assert.equal(table.pageCertification(table.paginate([rows[0], rows[3], rows[1]], 3)[0], [cert], []).status, "changed");
  assert.equal(table.pageCertification(pages[1], [cert], []).status, "none");
  const edited = table.paginate([{ ...rows[0], remarks: "Edited" }, ...rows.slice(1)], 3);
  assert.equal(table.pageCertification(edited[0], [cert], []).status, "changed");
  const last = { ...cert, pageNumber: 2, entryIds: [rows[3].id], snapshot: table.pageSnapshot(pages[1], []) };
  const changedTime = table.paginate([{ ...rows[0], total: 25 }, ...rows.slice(1)], 3);
  assert.equal(table.pageCertification(changedTime[1], [last], []).status, "changed", "carried totals changed");

  const endorsement = { id: "e", entryId: "f1", entryKind: "flight", kind: "SPIC", signerRole: "FI", signerName: "Capt. Cruz", operationForm: "", signature: "M1 1 L2 2", signedAt: "2026-03-01T12:00:00Z" };
  assert.equal(table.pageCertification(pages[0], [cert], [endorsement]).status, "changed");
  assert.equal(table.pageCertification(pages[1], [last], [endorsement]).status, "certified", "other page unaffected");
  assert.equal(table.endorsementsFor("f1", [endorsement], "sim").length, 0);
  const renewed = { ...cert, certifiedAt: "2026-03-05T01:02:03Z", snapshot: table.pageSnapshot(pages[0], [endorsement]) };
  assert.equal(table.pageCertification(pages[0], [cert, renewed], [endorsement]).status, "certified");
  assert.equal(table.pageCertification(pages[0], [renewed], [{ ...endorsement, signature: "M8 8 L10 10" }]).status, "changed");
  assert.equal(table.rowRemarks(rows[0], [endorsement]), "SPIC: signed by FI Capt. Cruz");
  const columns = table.columnGroups();
  assert.equal(columns.reduce((sum, group) => sum + group.span, 0), table.LOGBOOK_COLUMNS.length);
  assert.equal(table.LOGBOOK_COLUMNS[table.TOTALS_LABEL_SPAN].key, "se");
  const ldgDay = table.LOGBOOK_COLUMNS.find((column) => column.key === "landingsDay");
  assert.equal(table.formatColumnTotal(ldgDay, pages[0].thisPage), "2", "counts are not formatted as times");
  assert.equal(table.formatColumnTotal(table.LOGBOOK_COLUMNS.find((column) => column.key === "ifr"), pages[0].thisPage), "0:00");

  // A multi-pilot flight is logged as multi-pilot time, not SE/ME, with the new per-column fields.
  const mp = table.flightToRow({ ...record.normalizeFlight({ id: "mp", date: "2026-03-05", aircraftId: "mep", durationMinutes: 600 }), operation: "MP", engine: "", nightMinutes: 0, copilotMinutes: 600, picMinutes: 0, takeoffsDay: 1, picCapacity: "" }, aircraft[1]);
  assert.equal(mp.multiPilot, 600); assert.equal(mp.me, 0); assert.equal(mp.copilot, 600); assert.equal(mp.takeoffsDay, 1);
  const picus = table.flightToRow({ ...record.normalizeFlight({ id: "p", date: "2026-03-05", aircraftId: "sep", durationMinutes: 60, remarks: "Nav" }), nightMinutes: 0, picCapacity: "PICUS" });
  assert.equal(picus.remarks, "PICUS time · Nav");
});

test("only countersignatures for the current entry revision are active", () => {
  const { activeEndorsements } = loadSource("utils/record-history.ts");
  const old = { entryKind: "flight", entryId: "first" };
  const renewed = { ...old, entryRevision: 1 };
  const session = { entryKind: "sim", entryId: "first" };
  const all = [old, renewed, session];
  const first = { id: "first" };
  assert.deepEqual(activeEndorsements(all, [first], []), [old]);
  assert.deepEqual(activeEndorsements(all, [{ ...first, revision: 1 }], [first]), [renewed, session]);
  assert.deepEqual(activeEndorsements(all, [], []), []);
  assert.equal(all.length, 3);
});

test("FSTD sessions, countersignatures and certifications reject incomplete input", () => {
  const formats = loadSource("utils/flight-format.ts");
  const v = loadSource("utils/logbook-validation.ts", { "@/utils/flight-format": formats, "@/utils/signature": signature });
  const session = { date: "2026-03-02", device: "FNPT II", aircraftType: "", qualificationNumber: "", duration: "1:30", instructor: "", exercise: "" };
  assert.equal(v.validateSimSessionInput(session), null);
  assert.ok(v.validateSimSessionInput({ ...session, device: "FFS" }));
  assert.equal(v.validateSimSessionInput({ ...session, device: "FFS", aircraftType: "B747", qualificationNumber: "Q1" }), null);
  assert.ok(v.validateSimSessionInput({ ...session, duration: "0" }));
  assert.ok(v.validateSimSessionInput({ ...session, date: "2026-02-30" }));
  const endorsement = { entryId: "f1", entryKind: "flight", kind: "SPIC", signerRole: "FI", signerName: "Capt. Cruz", signerLicence: "", operator: "", operationForm: "", signature: "M10 10 L20 20" };
  assert.equal(v.validateEndorsementInput(endorsement), null);
  assert.ok(v.validateEndorsementInput({ ...endorsement, signerName: " " }));
  assert.ok(v.validateEndorsementInput({ ...endorsement, signature: "M10 10" }), "a single tap is not a signature");
  assert.ok(v.validateCertificationInput({ pageNumber: 1, entryIds: [], pilotName: "P", signature: "M1 1 L2 2" }));
  const input = { pageNumber: 1, entryIds: ["f1"], pilotName: "P", signature: "M1 1 L2 2", snapshot: "signed page" };
  assert.equal(v.validateCertificationInput(input), null);
  assert.ok(v.validateCertificationInput({ ...input, signature: "M1 1" }));
  assert.ok(v.validateCertificationInput({ ...input, snapshot: undefined }));
});

test("logbook PDF escapes entries, shows page totals and only trusts current certifications", () => {
  const table = logbookTable();
  const aircraftPdf = loadSource("services/aircraft-pdf.ts", { "@/utils/aircraft-details": {}, "expo-print": {}, "expo-sharing": {}, "expo-file-system": {}, "react-native": { Platform: { OS: "ios" } } });
  const pdf = loadSource("services/logbook-pdf.ts", { "@/services/aircraft-pdf": aircraftPdf, "@/utils/logbook-table": table, "@/utils/signature": signature, "expo-print": {}, "expo-sharing": {}, "expo-file-system": {}, "react-native": { Platform: { OS: "ios" } } });
  const plane = { id: "a", engineCategory: "Single-Engine" };
  const rows = table.buildLogbookRows([flightRecord().normalizeFlight({ id: "f1", date: "2026-03-01", createdAt: "x", aircraftId: "a", departure: "<b>RPLL</b>", destination: "RPLC", blockOff: "", blockOn: "", aircraftType: "C172", aircraftRegistration: "RP-C1", durationMinutes: 75, landings: "1", period: "Day", pilotRole: "PIC", instructor: "", remarks: "" }, plane)], [], [plane]);
  const pages = table.paginate(rows);
  const html = pdf.buildLogbookPdfHtml({ pilotName: "Juan <Dela> Cruz", licenceNumber: "PHL-123", address: "1 Main St\nManila", pages, endorsements: [], certifications: [{ pageNumber: 1, entryIds: ["other"], pilotName: "P", signature: "M1 1 L2 2\"/><script>", certifiedAt: "2026-03-02T00:00:00Z" }] });
  assert.ok(html.includes("&lt;b&gt;RPLL&lt;/b&gt;"));
  assert.ok(html.includes("Juan &lt;Dela&gt; Cruz"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("Total from previous pages"));
  assert.ok(html.includes(">1:15<"));
  assert.ok(html.includes("Current page contents need recertification"));
  assert.ok(html.includes("PHL-123"));
  assert.ok(html.includes("1 Main St<br />Manila"));
  const signed = { entryId: "f1", entryKind: "flight", kind: "Instruction", signerName: "John <Doe>", signerRole: "FI", signature: "M7 9 L30 40", signedAt: "2026-03-01T14:00:00Z" };
  const certification = { snapshot: table.pageSnapshot(pages[0], [signed]), pageNumber: 1, entryIds: ["f1"], pilotName: "Pilot", signature: "M5 2 L25 42", certifiedAt: "2026-03-02T00:00:00Z" };
  const render = (endorsements) => pdf.buildLogbookPdfHtml({ pilotName: "Pilot", licenceNumber: "", pages, endorsements, certifications: [certification] });
  const valid = render([signed]);
  assert.ok(valid.includes("John &lt;Doe&gt;"));
  assert.ok(valid.includes(signed.signature) && valid.includes(certification.signature));
  const changed = render([{ ...signed, signature: 'M1 1 L4 4"/><script>' }]);
  assert.ok(!changed.includes("<script>") && !changed.includes(certification.signature));
  assert.ok(changed.includes("Not certified."));
});

test("the native repository survives reopening and enforces aircraft relationships", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "pspace-records-"));
  const connections = [];
  t.after(() => { connections.forEach((db) => db.close()); rmSync(directory, { recursive: true }); });
  const sqlite = {
    async openDatabaseAsync(name) {
      const db = new DatabaseSync(join(directory, name));
      connections.push(db);
      return {
        execAsync: async (sql) => db.exec(sql),
        runAsync: async (sql, ...args) => db.prepare(sql).run(...args),
        getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args),
        getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args),
      };
    },
  };
  const dependencies = { "expo-sqlite": sqlite, "@/utils/record-history": loadSource("utils/record-history.ts") };
  const first = loadSource("services/local-records.ts", dependencies);
  assert.equal((await first.loadAircraft()).length, 0);
  const aircraft = { id: "qa-aircraft", registration: "QA123", makeModelVariant: "Cessna / 172S" };
  const flight = { id: "qa-flight", aircraftId: aircraft.id, remarks: "Saved locally", period: "Night", durationMinutes: 90 };
  await first.saveAircraft(aircraft);
  await first.saveFlight(flight);
  await assert.rejects(first.saveAircraft({ ...aircraft, id: "duplicate-registration" }));
  await assert.rejects(first.saveFlight({ ...flight, id: "orphan-flight", aircraftId: "missing" }));
  await first.saveProfile({ fullName: "Test Pilot" });
  await first.saveProfile({ fullName: "Updated Pilot" });
  const reopened = loadSource("services/local-records.ts", dependencies);
  assert.equal((await reopened.loadAircraft())[0].registration, "QA123");
  assert.equal((await reopened.loadFlights())[0].remarks, "Saved locally");
  assert.equal((await reopened.loadFlights())[0].period, "Night");
  assert.equal((await reopened.loadProfile()).fullName, "Updated Pilot");
  assert.equal((await reopened.loadCollection("sim-sessions", "owner-a")).length, 0);
  await reopened.saveCollection("sim-sessions", [{ id: "s1" }], "owner-a");
  await reopened.saveCollection("sim-sessions", [{ id: "s1" }, { id: "s2" }], "owner-a");
  assert.equal((await loadSource("services/local-records.ts", dependencies).loadCollection("sim-sessions", "owner-a")).length, 2);
  assert.equal((await reopened.loadCollection("sim-sessions", "owner-b")).length, 0, "collections are kept per account");
  const ink = "M12 24 L32 76";
  await first.saveSetting("pilot-details", { signature: ink }, "owner-a");
  assert.equal((await reopened.loadSetting("pilot-details", "owner-a")).signature, ink);
  assert.equal(await reopened.loadSetting("pilot-details", "owner-b"), null);
  for (const key of ["endorsements", "certifications"]) {
    await first.saveCollection(key, [{ id: "record", signature: ink }], "owner-a");
    assert.equal((await reopened.loadCollection(key, "owner-a"))[0].signature, ink);
    assert.equal((await reopened.loadCollection(key, "owner-b")).length, 0);
  }
});
