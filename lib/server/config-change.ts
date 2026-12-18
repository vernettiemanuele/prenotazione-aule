// Modifiche di configurazione che toccano prenotazioni esistenti (SPEC §6.8): chiusure, aule
// disattivate o rese non prenotabili, politica cambiata, fasce disattivate, fine anno anticipata.
// Schema unico: si calcolano le prenotazioni future coinvolte; se ce ne sono, senza conferma
// e motivo si restituisce solo l'anteprima; con la conferma, modifica e annullamento in blocco
// avvengono nella stessa transazione e finiscono nell'AuditLog.
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog, type AuditAction } from "@/lib/audit";
import { slotStartInstant } from "@/lib/booking/calendar";
import { BookingError } from "@/lib/booking/errors";
import { todayInRome } from "@/lib/dates";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { Actor } from "./booking-service";

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export type ImpactRow = {
  id: string;
  date: string;
  roomCode: string;
  slotLabel: string;
  description: string;
};

export type ConfigChangeResult<T> = { kind: "preview"; impact: ImpactRow[] } | { kind: "done"; cancelled: number; result: T };

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

/** Prenotazioni e lezioni ACTIVE/PENDING che corrispondono al filtro e non sono ancora iniziate. */
export async function findImpact(db: typeof prisma | Tx, where: Prisma.BookingWhereInput, now: Date) {
  const rows = await db.booking.findMany({
    where: {
      AND: [where, { status: { in: [...OCCUPYING] }, date: { gte: todayInRome(now) } }],
    },
    include: {
      room: { select: { code: true } },
      timeSlot: { select: { label: true, order: true, startTime: true } },
      owner: { select: { displayName: true } },
      schoolClass: { select: { name: true } },
    },
    orderBy: [{ date: "asc" }],
  });
  return rows
    .filter((b) => slotStartInstant(b.date, b.timeSlot.startTime) > now)
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.timeSlot.order - b.timeSlot.order || a.room.code.localeCompare(b.room.code),
    );
}

function describe(b: Awaited<ReturnType<typeof findImpact>>[number]): ImpactRow {
  const className = b.schoolClass?.name ?? b.classNote;
  return {
    id: b.id,
    date: b.date,
    roomCode: b.room.code,
    slotLabel: b.timeSlot.label,
    description:
      b.kind === "LESSON"
        ? `lezione${className ? ` ${className}` : ""} (${b.owner.displayName})`
        : `${b.status === "PENDING" ? "richiesta in attesa" : "prenotazione"} di ${b.owner.displayName}${b.purpose ? ` — ${b.purpose}` : ""}`,
  };
}

/**
 * Esegue una modifica di configurazione con anteprima e annullamento in blocco.
 * `impactWhere` individua le prenotazioni coinvolte; `apply` salva la modifica nella stessa transazione.
 */
export async function runConfigChange<T>(
  actor: Actor,
  change: {
    impactWhere: Prisma.BookingWhereInput | null;
    confirm: boolean;
    reason?: string | null;
    apply: (tx: Tx) => Promise<T>;
    audit: (result: T) => {
      action: AuditAction;
      entityType: string;
      entityId: string;
      details: Prisma.InputJsonObject;
    };
  },
  now: Date = new Date(),
): Promise<ConfigChangeResult<T>> {
  if (actor.role !== "ADMIN") throw new BookingError("FORBIDDEN", ["Operazione riservata all'amministratore."]);
  const reason = change.reason?.trim().slice(0, 200) || null;

  if (change.impactWhere) {
    const impact = await findImpact(prisma, change.impactWhere, now);
    if (impact.length > 0 && !change.confirm) return { kind: "preview", impact: impact.map(describe) };
    if (impact.length > 0 && !reason) {
      throw new BookingError("VALIDATION", ["Indica il motivo dell'annullamento: sarà visibile ai docenti."]);
    }
  }

  return prisma.$transaction(async (tx) => {
    // Ricalcolo dentro la transazione: annullo esattamente ciò che è coinvolto adesso.
    const rows = change.impactWhere ? await findImpact(tx, change.impactWhere, now) : [];
    if (rows.length > 0 && !reason) {
      throw new BookingError("VALIDATION", ["Nel frattempo sono comparse prenotazioni coinvolte: rivedi l'anteprima."]);
    }
    const ids = rows.map((r) => r.id);
    const result = await change.apply(tx);
    const audit = change.audit(result);
    if (ids.length) {
      await tx.booking.updateMany({
        where: { id: { in: ids }, status: { in: [...OCCUPYING] } },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancelledById: actor.id,
          cancellationReason: reason,
        },
      });
      // Serie rimaste senza occorrenze attive: annullate anche loro.
      const seriesIds = [...new Set(rows.flatMap((r) => (r.seriesId ? [r.seriesId] : [])))];
      if (seriesIds.length) {
        const stillActive = await tx.booking.findMany({
          where: {
            seriesId: { in: seriesIds },
            status: { in: [...OCCUPYING] },
          },
          select: { seriesId: true },
          distinct: ["seriesId"],
        });
        const alive = new Set(stillActive.map((r) => r.seriesId));
        const dead = seriesIds.filter((id) => !alive.has(id));
        if (dead.length)
          await tx.bookingSeries.updateMany({
            where: { id: { in: dead } },
            data: { status: "CANCELLED" },
          });
      }
      await writeAuditLog(
        {
          userId: actor.id,
          action: "BOOKING_CANCELLED",
          entityType: audit.entityType,
          entityId: audit.entityId,
          details: {
            reason,
            cause: audit.action,
            bookings: rows.map((b) => ({
              id: b.id,
              room: b.room.code,
              date: b.date,
              slot: b.timeSlot.label,
              owner: b.ownerId,
            })),
          },
        },
        tx,
      );
    }
    await writeAuditLog(
      {
        userId: actor.id,
        action: audit.action,
        entityType: audit.entityType,
        entityId: audit.entityId,
        details: {
          ...audit.details,
          cancelledBookings: ids.length,
          ...(ids.length ? { reason } : {}),
        },
      },
      tx,
    );
    return { kind: "done" as const, cancelled: ids.length, result };
  });
}
