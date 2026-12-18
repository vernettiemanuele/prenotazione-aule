// Approvazioni e limiti sul DB: approvazione e rifiuto (singole e serie), scadenza delle
// richieste, limite settimanale con esenzione di staff e admin, contatore.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let approvals: typeof import("@/lib/server/approval-service");
let single: typeof import("@/lib/server/booking-service");
let series: typeof import("@/lib/server/series-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let EXPIRED_REASON: string;
let ids: FixtureIds;

// Mercoledì 16/12/2026, 08:00 a Roma.
const NOW = new Date("2026-12-16T07:00:00Z");
const TUE = "2027-01-12";
const WED = "2027-01-13";

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  approvals = await import("@/lib/server/approval-service");
  single = await import("@/lib/server/booking-service");
  series = await import("@/lib/server/series-service");
  ({ BookingError } = await import("@/lib/booking/errors"));
  ({ EXPIRED_REASON } = await import("@/lib/booking/limits"));
  ids = await seedBookingFixture(prisma);
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
  await prisma.bookingSeries.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.weeklyLimit.deleteMany();
});

const rossi = () => ({ id: ids.rossi, role: "TEACHER" as const });
const bianchi = () => ({ id: ids.bianchi, role: "TEACHER" as const });
const staff = () => ({ id: ids.staff, role: "STAFF" as const });

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

function requestOnApprovalRoom(date = TUE, slots = [ids.s1, ids.s2]) {
  return single.createSingleBooking(rossi(), { roomId: ids.approval, date, timeSlotIds: slots, purpose: "Titolazioni" }, NOW);
}

describe("approvazione e rifiuto", () => {
  it("lo staff approva: tutte le ore diventano attive, con chi ha approvato", async () => {
    const { status, pendingReason } = await requestOnApprovalRoom();
    expect({ status, pendingReason }).toEqual({ status: "PENDING", pendingReason: "APPROVAL" });

    const [request] = await approvals.getPendingRequests(NOW);
    expect(request).toMatchObject({ isSeries: false, reason: "APPROVAL", dates: [TUE], purpose: "Titolazioni" });
    expect(request.slots.map((s) => s.order)).toEqual([1, 2]);
    expect(await approvals.countPendingRequests(NOW)).toBe(1);

    await approvals.decideRequest(staff(), { key: request.key, decision: "approve" }, NOW);
    const rows = await prisma.booking.findMany();
    expect(rows.map((r) => [r.status, r.approvedById])).toEqual([
      ["ACTIVE", ids.staff],
      ["ACTIVE", ids.staff],
    ]);
    expect(await approvals.countPendingRequests(NOW)).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: "BOOKING_APPROVED" } })).toBe(1);
  });

  it("il rifiuto richiede un motivo, è visibile al docente e libera lo slot", async () => {
    await requestOnApprovalRoom();
    const [request] = await approvals.getPendingRequests(NOW);
    expect((await errorOf(approvals.decideRequest(staff(), { key: request.key, decision: "reject" }, NOW))).code).toBe(
      "VALIDATION",
    );

    await approvals.decideRequest(staff(), { key: request.key, decision: "reject", reason: "Laboratorio in manutenzione" }, NOW);
    const rows = await prisma.booking.findMany();
    expect(rows.every((r) => r.status === "REJECTED" && r.rejectionReason === "Laboratorio in manutenzione")).toBe(true);

    // Lo slot è di nuovo libero.
    const other = await single.createSingleBooking(staff(), { roomId: ids.approval, date: TUE, timeSlotIds: [ids.s1] }, NOW);
    expect(other.status).toBe("ACTIVE");
  });

  it("un docente non decide; una richiesta già decisa non si decide di nuovo", async () => {
    await requestOnApprovalRoom();
    const [request] = await approvals.getPendingRequests(NOW);
    expect((await errorOf(approvals.decideRequest(bianchi(), { key: request.key, decision: "approve" }, NOW))).code).toBe(
      "FORBIDDEN",
    );
    await approvals.decideRequest(staff(), { key: request.key, decision: "approve" }, NOW);
    expect((await errorOf(approvals.decideRequest(staff(), { key: request.key, decision: "reject", reason: "x" }, NOW))).code).toBe(
      "NOT_FOUND",
    );
  });

  it("la richiesta in attesa blocca lo slot per gli altri", async () => {
    await requestOnApprovalRoom();
    const error = await errorOf(
      single.createSingleBooking(bianchi(), { roomId: ids.approval, date: TUE, timeSlotIds: [ids.s2] }, NOW),
    );
    expect(error.code).toBe("CONFLICT");
  });

  it("si approva l'intera serie", async () => {
    const created = await series.createSeries(
      rossi(),
      { roomId: ids.approval, date: TUE, endDate: "2027-02-02", timeSlotIds: [ids.s3] },
      NOW,
    );
    expect(created).toMatchObject({ status: "PENDING", created: 4 });
    const [request] = await approvals.getPendingRequests(NOW);
    expect(request).toMatchObject({ isSeries: true, dates: ["2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02"] });

    await approvals.decideRequest(staff(), { key: request.key, decision: "approve" }, NOW);
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(4);
    expect(await prisma.bookingSeries.findUniqueOrThrow({ where: { id: created.seriesId } })).toMatchObject({
      status: "ACTIVE",
      approvedById: ids.staff,
    });
  });
});

describe("scadenza", () => {
  it("una richiesta non decisa entro l'inizio dell'ora decade come rifiutata", async () => {
    await requestOnApprovalRoom(TUE, [ids.s1, ids.s2]);
    // Martedì 12/01/2027 alle 09:00 a Roma: la 1ª ora (08:00) è iniziata, la 2ª (08:55) anche.
    const later = new Date("2027-01-12T08:00:00Z");
    expect(await approvals.countPendingRequests(later)).toBe(0);
    expect(await approvals.getPendingRequests(later)).toEqual([]);
    const rows = await prisma.booking.findMany();
    expect(rows.every((r) => r.status === "REJECTED" && r.rejectionReason === EXPIRED_REASON)).toBe(true);
  });

  it("prima dell'inizio non decade", async () => {
    await requestOnApprovalRoom(TUE, [ids.s3]);
    expect(await approvals.expireStaleRequests(new Date("2027-01-12T08:00:00Z"))).toBe(0); // 09:00, la 3ª è alle 09:50
    expect(await approvals.countPendingRequests(new Date("2027-01-12T08:00:00Z"))).toBe(1);
  });

  it("in una serie decadono solo le date passate; la serie decade quando non ne resta nessuna", async () => {
    const { seriesId } = await series.createSeries(
      rossi(),
      { roomId: ids.approval, date: TUE, endDate: "2027-01-19", timeSlotIds: [ids.s1] },
      NOW,
    );
    const afterFirst = new Date("2027-01-13T07:00:00Z");
    const [request] = await approvals.getPendingRequests(afterFirst);
    expect(request.dates).toEqual(["2027-01-19"]);
    expect((await prisma.bookingSeries.findUniqueOrThrow({ where: { id: seriesId } })).status).toBe("PENDING");

    await approvals.expireStaleRequests(new Date("2027-01-20T07:00:00Z"));
    expect(await prisma.bookingSeries.findUniqueOrThrow({ where: { id: seriesId } })).toMatchObject({
      status: "REJECTED",
      rejectionReason: EXPIRED_REASON,
    });
  });
});

describe("limite settimanale", () => {
  beforeEach(async () => {
    await prisma.weeklyLimit.create({ data: { roomType: "LAB", maxHoursPerWeek: 3 } });
  });

  it("entro il limite è attiva, oltre il limite nasce in attesa", async () => {
    const book = (date: string, slots: string[], actor = rossi()) =>
      single.createSingleBooking(actor, { roomId: ids.lab, date, timeSlotIds: slots }, NOW);
    expect((await book(TUE, [ids.s1, ids.s2])).status).toBe("ACTIVE");
    expect((await book(WED, [ids.s1])).status).toBe("ACTIVE"); // 3 ore: limite raggiunto
    expect(await book(WED, [ids.s2])).toMatchObject({ status: "PENDING", pendingReason: "WEEKLY_LIMIT" });
    // La settimana dopo si riparte da zero.
    expect((await book("2027-01-19", [ids.s1])).status).toBe("ACTIVE");

    const [request] = await approvals.getPendingRequests(NOW);
    expect(request.reason).toBe("WEEKLY_LIMIT");
  });

  it("contano anche le richieste in attesa; le annullate no", async () => {
    const first = await single.createSingleBooking(rossi(), { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s1, ids.s2, ids.s3] }, NOW);
    expect(
      (await single.createSingleBooking(rossi(), { roomId: ids.lab, date: WED, timeSlotIds: [ids.s1] }, NOW)).status,
    ).toBe("PENDING");
    await single.cancelBookingGroup(rossi(), first.batchId, null, NOW);
    expect(
      (await single.createSingleBooking(rossi(), { roomId: ids.lab, date: WED, timeSlotIds: [ids.s2] }, NOW)).status,
    ).toBe("ACTIVE");
  });

  it("le ore degli altri docenti e le lezioni non contano", async () => {
    await single.createSingleBooking(bianchi(), { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s1, ids.s2, ids.s3] }, NOW);
    expect(
      (await single.createSingleBooking(rossi(), { roomId: ids.lab, date: WED, timeSlotIds: [ids.s1, ids.s2, ids.s3] }, NOW))
        .status,
    ).toBe("ACTIVE");
  });

  it("staff e admin sono esenti, anche quando prenotano per conto di un docente", async () => {
    const result = await single.createSingleBooking(
      staff(),
      { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s1, ids.s2, ids.s3, ids.s4], ownerId: ids.rossi },
      NOW,
    );
    expect(result.status).toBe("ACTIVE");
  });

  it("ricorrente: basta una settimana oltre il limite perché la serie vada in approvazione", async () => {
    await single.createSingleBooking(rossi(), { roomId: ids.lab, date: "2027-01-20", timeSlotIds: [ids.s1, ids.s2] }, NOW);
    const input = { roomId: ids.lab, date: TUE, endDate: "2027-01-26", timeSlotIds: [ids.s3, ids.s4] };
    const preview = await series.previewSeries(rossi(), input, NOW);
    expect(preview).toMatchObject({ status: "PENDING", pendingReason: "WEEKLY_LIMIT", overLimitWeeks: ["2027-01-18"] });
    const created = await series.createSeries(rossi(), input, NOW);
    expect(created).toMatchObject({ status: "PENDING", pendingReason: "WEEKLY_LIMIT", created: 3 });
  });

  it("senza limite per quel tipo di aula non c'è controllo", async () => {
    await prisma.weeklyLimit.update({ where: { roomType: "LAB" }, data: { maxHoursPerWeek: null } });
    expect(
      (await single.createSingleBooking(rossi(), { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s1, ids.s2, ids.s3, ids.s4] }, NOW))
        .status,
    ).toBe("ACTIVE");
  });
});
