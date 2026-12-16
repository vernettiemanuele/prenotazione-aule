// Dati di esempio (SPEC §11). Edifici, piani e aule reali dalla planimetria DADA 2026/27
// (SPEC Appendice B). Le posizioni sulla mappa seguono a grandi linee la pianta.
// Capienze e attrezzature sono valori plausibili da far correggere all'admin.
import type { RoomType } from "../lib/generated/prisma/enums";

export const SETTINGS = {
  schoolYearStart: "2026-09-14",
  lastLessonDay: "2027-06-09",
  schoolYearEnd: "2027-08-31",
  singleBookingWindowDays: 60,
};

// Orari di esempio, modificabili dall'admin.
// Fasce dell'orario reale (PDF "Orario dal 19 ottobre 2026"): intervallo 10:40–10:55,
// pausa pranzo 13:35–13:55, rientri pomeridiani in 7ª e 8ª ora.
export const TIME_SLOTS = [
  { order: 1, label: "1ª ora", startTime: "08:00", endTime: "08:50" },
  { order: 2, label: "2ª ora", startTime: "08:50", endTime: "09:50" },
  { order: 3, label: "3ª ora", startTime: "09:50", endTime: "10:40" },
  { order: 4, label: "4ª ora", startTime: "10:55", endTime: "11:50" },
  { order: 5, label: "5ª ora", startTime: "11:50", endTime: "12:45" },
  { order: 6, label: "6ª ora", startTime: "12:45", endTime: "13:35" },
  { order: 7, label: "7ª ora", startTime: "13:55", endTime: "14:45" },
  { order: 8, label: "8ª ora", startTime: "14:45", endTime: "15:35" },
];

// Chiusure principali dell'a.s. 2026/27 (date di esempio, da allineare al calendario regionale).
export const CLOSURES = [
  { startDate: "2026-12-07", endDate: "2026-12-08", reason: "Ponte dell'Immacolata" },
  { startDate: "2026-12-23", endDate: "2027-01-06", reason: "Vacanze di Natale" },
  { startDate: "2027-02-08", endDate: "2027-02-09", reason: "Carnevale" },
  { startDate: "2027-03-25", endDate: "2027-03-30", reason: "Vacanze di Pasqua" },
  { startDate: "2027-06-02", endDate: "2027-06-02", reason: "Festa della Repubblica" },
];

export const DISCIPLINES: Record<string, string> = {
  Scienze: "#6fa8dc",
  "Tecniche e tecnologie di rappresentazione grafica": "#7f7f7f",
  Religione: "#e8731a",
  "Informatica – Robotica": "#6aa84f",
  Geografia: "#d0646c",
  "Alternativa IRC": "#f1c232",
  Inglese: "#1f4e79",
  Diritto: "#f4c7a6",
  Italiano: "#e03ee0",
  Sostegno: "#8e3a96",
  Matematica: "#a52a2a",
  Fisica: "#9a9ad1",
  "Chimica – Biotecnologie sanitarie": "#4f5bd5",
  Chimica: "#1a1ac8",
};

type SeedRoom = {
  code: string;
  name?: string; // default "Aula <codice>"
  type?: RoomType; // default CLASSROOM
  discipline?: keyof typeof DISCIPLINES;
  map: [x: number, y: number, w: number, h: number];
  capacity?: number;
  equipment?: string[];
  bookingPolicy?: "ALL" | "STAFF_ONLY";
  requiresApproval?: boolean;
  notes?: string;
};

type SeedFloor = { level: number; label: string; grid: [width: number, height: number]; rooms: SeedRoom[] };
type SeedBuilding = { code: string; name: string; floors: SeedFloor[] };

const lab = (code: string, name: string, map: SeedRoom["map"], extra: Partial<SeedRoom> = {}): SeedRoom => ({
  code,
  name,
  type: "LAB",
  map,
  ...extra,
});

/** Fila di aule affiancate, da sinistra a destra. */
function row(codes: string[], discipline: SeedRoom["discipline"], startX: number, y: number, w = 3, h = 3): SeedRoom[] {
  return codes.map((code, i) => ({ code, discipline, map: [startX + i * w, y, w, h] }));
}

const PC = ["30 PC", "proiettore"];

export const BUILDINGS: SeedBuilding[] = [
  {
    code: "PRINC",
    name: "Edificio Principale",
    floors: [
      {
        level: -1,
        label: "Seminterrato",
        grid: [46, 13],
        rooms: [
          { code: "13SI", discipline: "Scienze", map: [0, 6, 4, 4] },
          lab("12SI", "Laboratorio TPSEE", [4, 6, 6, 4]),
          { code: "11SI", discipline: "Religione", map: [10, 6, 2, 4] },
          { code: "10SI", discipline: "Geografia", map: [12, 6, 2, 4] },
          { code: "09SI", discipline: "Tecniche e tecnologie di rappresentazione grafica", map: [14, 6, 2, 4] },
          lab("08SI", "Laboratorio Elettronica", [16, 6, 5, 4]),
          lab("07SI", "Laboratorio Sistemi – LabVIEW", [21, 0, 4, 5]),
          lab("06SI", "Laboratorio Elettrotecnica", [21, 7, 4, 6]),
          { code: "05SI", discipline: "Tecniche e tecnologie di rappresentazione grafica", map: [25, 6, 4, 3] },
          { code: "04SI", map: [30, 2, 4, 3] },
          lab("03SI", "Laboratorio Multimediale 3", [34, 6, 4, 3], { equipment: PC }),
          lab("01SI", "Laboratorio Multimediale 1", [38, 1, 4, 3], { equipment: PC }),
          lab("02SI", "Laboratorio Multimediale 2", [42, 5, 2, 5], { equipment: PC }),
        ],
      },
      {
        level: 0,
        label: "Piano terra",
        grid: [26, 10],
        rooms: [
          { code: "20ST", discipline: "Religione", map: [8, 0, 3, 3] },
          { code: "18ST", discipline: "Inglese", map: [11, 0, 2, 3] },
          { code: "17ST", discipline: "Inglese", map: [13, 0, 2, 3] },
          { code: "24ST", discipline: "Diritto", map: [0, 4, 2, 3] },
          ...row(["23ST"], "Diritto", 2, 4),
          ...row(["22ST", "21ST", "19ST", "16ST", "15ST"], "Inglese", 5, 4),
          {
            code: "14ST",
            name: "Aula Magna",
            type: "MEETING_ROOM",
            map: [20, 4, 5, 5],
            capacity: 150,
            equipment: ["proiettore", "impianto audio"],
            bookingPolicy: "STAFF_ONLY",
          },
        ],
      },
      {
        level: 1,
        label: "Primo piano",
        grid: [43, 6],
        rooms: [
          ...row(["38S1", "37S1"], "Italiano", 0, 2),
          ...row(["36S1"], "Sostegno", 6, 2),
          ...row(
            ["35S1", "34S1", "33S1", "32S1", "31S1", "30S1", "29S1", "28S1", "27S1", "26S1", "25S1"],
            "Italiano",
            9,
            2,
          ),
        ],
      },
      {
        level: 2,
        label: "Secondo piano",
        grid: [40, 6],
        rooms: [
          ...row(["52S2"], "Scienze", 0, 2),
          ...row(["51S2", "50S2", "49S2"], "Fisica", 3, 2),
          ...row(["48S2", "47S2", "45S2", "44S2", "43S2", "42S2", "41S2", "40S2", "39S2"], "Matematica", 12, 2),
          { code: "46S2", map: [19, 0, 2, 2], notes: "Disciplina da verificare con la scuola." },
        ],
      },
      {
        level: 3,
        label: "Sottotetto",
        grid: [36, 5],
        rooms: [
          lab("55S3", "Laboratorio Fisica 2", [4, 1, 6, 3], { discipline: "Fisica" }),
          lab("54S3", "Laboratorio Fisica 1", [10, 1, 6, 3], {
            discipline: "Fisica",
            notes: "Disciplina da verificare con la scuola.",
          }),
          { code: "53S3", name: "Aula Biotecnologie Sanitarie", discipline: "Chimica – Biotecnologie sanitarie", map: [24, 1, 8, 3] },
        ],
      },
    ],
  },
  {
    code: "LAB",
    name: "Edificio Laboratori",
    floors: [
      {
        level: 0,
        label: "Piano terra",
        grid: [40, 8],
        rooms: [
          lab("70LT", "Laboratorio Smart Lab", [0, 3, 4, 5]),
          { code: "69LT", name: "Aula 3.0", map: [4, 3, 2, 5], equipment: ["LIM", "arredi mobili"] },
          lab("68LT", "Laboratorio Sistemi e reti", [6, 3, 2, 5], { equipment: PC }),
          lab("67LT", "Laboratorio INFO 1", [8, 3, 2, 5], { equipment: PC }),
          lab("66LT", "Laboratorio INFO 2", [10, 3, 2, 5], { equipment: PC }),
          lab("65LT", "Laboratorio Logistica (65LT)", [12, 3, 2, 5]),
          lab("64LT", "Laboratorio INFO 3", [14, 0, 5, 2], { equipment: PC }),
          lab("62LT", "Laboratorio Energetica", [20, 3, 4, 5]),
          lab("61LT", "Laboratorio Logistica (61LT)", [24, 3, 2, 5]),
          lab("60LT", "Laboratorio Sistemi automatici industriali", [26, 3, 3, 5]),
          { code: "58LT", discipline: "Chimica", map: [27, 0, 3, 2] },
          lab("59LT", "Laboratorio Macchine a fluido", [29, 3, 3, 5]),
          lab("57LT", "Laboratorio Prototipazione", [32, 3, 4, 5]),
          lab("56LT", "Laboratorio Prove tecnologiche e M.U.", [36, 3, 4, 5]),
        ],
      },
      {
        level: 1,
        label: "Primo piano",
        grid: [30, 7],
        rooms: [
          { code: "80L1", discipline: "Chimica", map: [0, 4, 2, 3] },
          lab("79L1", "Laboratorio Chimica biennio", [2, 2, 4, 5], {
            requiresApproval: true,
            notes: "Prenotazione soggetta ad approvazione (presenza del tecnico).",
          }),
          lab("78L1", "Laboratorio Analisi chimica classi 3ª", [6, 2, 4, 5]),
          lab("76L1", "Laboratorio Organica", [10, 2, 4, 5]),
          { code: "77L1", discipline: "Chimica", map: [14, 0, 2, 2] },
          { code: "75L1", discipline: "Chimica", map: [16, 0, 2, 2] },
          lab("74L1", "Laboratorio Igiene", [14, 2, 2, 5]),
          lab("73L1", "Laboratorio Analisi chimica classi 4ª e 5ª", [18, 2, 5, 5]),
          lab("72L1", "Laboratorio Strumentale", [24, 2, 2, 5]),
          lab("71L1", "Laboratorio Microbiologia", [26, 2, 3, 5]),
        ],
      },
    ],
  },
  {
    code: "EST",
    name: "Aule esterne",
    floors: [
      {
        level: 0,
        label: "Piano unico",
        grid: [14, 4],
        rooms: [
          { code: "84EI", discipline: "Alternativa IRC", map: [0, 0, 2, 3] },
          { code: "85EI", map: [2, 0, 2, 3] },
          ...row(["86EI"], "Informatica – Robotica", 5, 0, 2),
          ...row(["87EI", "88EI"], "Informatica – Robotica", 8, 0, 2),
        ],
      },
    ],
  },
];

export const DEMO_USERS = [
  { username: "staff", displayName: "Segreteria Didattica", email: "segreteria@esempio.invalid", role: "STAFF" as const },
  { username: "m.rossi", displayName: "Mario Rossi", email: "mario.rossi@esempio.invalid", role: "TEACHER" as const },
  { username: "l.bianchi", displayName: "Laura Bianchi", email: "laura.bianchi@esempio.invalid", role: "TEACHER" as const },
  { username: "g.verdi", displayName: "Giulia Verdi", email: "giulia.verdi@esempio.invalid", role: "TEACHER" as const },
];

export const CLASSES = [
  { name: "1A INF", track: "Informatica", year: 1 },
  { name: "3A INF", track: "Informatica", year: 3 },
  { name: "4A INF", track: "Informatica", year: 4 },
  { name: "5A INF", track: "Informatica", year: 5 },
  { name: "3A CHI", track: "Chimica", year: 3 },
  { name: "4A CHI", track: "Chimica", year: 4 },
  { name: "3A MEC", track: "Meccanica", year: 3 },
  { name: "4A ELT", track: "Elettrotecnica", year: 4 },
];
