import { describe, expect, it } from "vitest";
import {
  canAccessAdmin,
  canBookRoomWithPolicy,
  canManageBooking,
  hasRole,
  isStaffOrAdmin,
} from "@/lib/auth/permissions";
import { navItemsFor } from "@/lib/navigation";

describe("gerarchia dei ruoli", () => {
  it("TEACHER < STAFF < ADMIN", () => {
    expect(hasRole("TEACHER", "TEACHER")).toBe(true);
    expect(hasRole("TEACHER", "STAFF")).toBe(false);
    expect(hasRole("STAFF", "TEACHER")).toBe(true);
    expect(hasRole("STAFF", "ADMIN")).toBe(false);
    expect(hasRole("ADMIN", "STAFF")).toBe(true);
  });

  it("solo l'admin accede all'amministrazione", () => {
    expect(canAccessAdmin("TEACHER")).toBe(false);
    expect(canAccessAdmin("STAFF")).toBe(false);
    expect(canAccessAdmin("ADMIN")).toBe(true);
  });

  it("staff e admin accedono alle funzioni di staff", () => {
    expect(isStaffOrAdmin("TEACHER")).toBe(false);
    expect(isStaffOrAdmin("STAFF")).toBe(true);
    expect(isStaffOrAdmin("ADMIN")).toBe(true);
  });
});

describe("politica di prenotazione dell'aula", () => {
  it("le aule ALL sono prenotabili da tutti", () => {
    expect(canBookRoomWithPolicy("TEACHER", "ALL")).toBe(true);
  });

  it("le aule STAFF_ONLY (aula magna) non sono prenotabili dai docenti", () => {
    expect(canBookRoomWithPolicy("TEACHER", "STAFF_ONLY")).toBe(false);
    expect(canBookRoomWithPolicy("STAFF", "STAFF_ONLY")).toBe(true);
    expect(canBookRoomWithPolicy("ADMIN", "STAFF_ONLY")).toBe(true);
  });
});

describe("gestione delle prenotazioni", () => {
  const booking = { ownerId: "docente-a" };

  it("il proprietario può gestire la propria prenotazione", () => {
    expect(canManageBooking({ id: "docente-a", role: "TEACHER" }, booking)).toBe(true);
  });

  it("un docente non può gestire la prenotazione di un altro", () => {
    expect(canManageBooking({ id: "docente-b", role: "TEACHER" }, booking)).toBe(false);
  });

  it("staff e admin possono gestire qualsiasi prenotazione", () => {
    expect(canManageBooking({ id: "x", role: "STAFF" }, booking)).toBe(true);
    expect(canManageBooking({ id: "y", role: "ADMIN" }, booking)).toBe(true);
  });
});

describe("menu per ruolo", () => {
  const hrefs = (role: Parameters<typeof navItemsFor>[0]) => navItemsFor(role).map((i) => i.href);

  it("il docente non vede le voci di staff e admin", () => {
    expect(hrefs("TEACHER")).toEqual(["/disponibilita", "/prenotazioni"]);
  });

  it("lo staff vede approvazioni e orario ma non l'amministrazione", () => {
    expect(hrefs("STAFF")).toContain("/approvazioni");
    expect(hrefs("STAFF")).not.toContain("/admin");
  });

  it("l'admin vede tutto", () => {
    expect(hrefs("ADMIN")).toContain("/admin");
  });
});
