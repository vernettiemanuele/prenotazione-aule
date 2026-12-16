// Crea gli utenti da un CSV username;nome;email;ruolo (in attesa dell'import dall'area admin, fase 7).
//
//   npm run import:utenti -- dati/docenti.csv                  password temporanee casuali,
//                                                               salvate in dati/docenti-password.csv
//   npm run import:utenti -- dati/docenti.csv --password X     stessa password per tutti (solo sviluppo)
//
// Gli utenti già esistenti (stesso username) vengono saltati. Al primo accesso è sempre
// richiesto il cambio password.
import "dotenv/config";
import { writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { createPrismaClient } from "../lib/prisma-client";
import { generateTemporaryPassword, hashPassword } from "../lib/auth/password";
import { parseUsersCsv } from "../lib/users/import-csv";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const passwordIndex = args.indexOf("--password");
  const sharedPassword = passwordIndex >= 0 ? args[passwordIndex + 1] : undefined;
  if (!file || (passwordIndex >= 0 && !sharedPassword)) {
    console.error("Uso: npm run import:utenti -- <file.csv> [--password <password>]");
    process.exitCode = 1;
    return;
  }

  const { users, errors } = parseUsersCsv(readFileSync(file, "utf8"));
  if (errors.length > 0) {
    console.error(`${errors.length} righe in errore, nessun utente creato:`);
    for (const e of errors) console.error(`  riga ${e.line}: ${e.message}`);
    process.exitCode = 1;
    return;
  }

  const prisma = createPrismaClient();
  try {
    const existing = await prisma.user.findMany({ select: { username: true, email: true } });
    const usernames = new Set(existing.map((u) => u.username));
    const emails = new Set(existing.map((u) => u.email).filter(Boolean));
    const toCreate = users.filter((u) => !usernames.has(u.username));
    const emailClash = toCreate.filter((u) => u.email && emails.has(u.email));
    if (emailClash.length > 0) {
      console.error("Email già usate da altri utenti, nessun utente creato:");
      for (const u of emailClash) console.error(`  riga ${u.line}: ${u.email}`);
      process.exitCode = 1;
      return;
    }

    const passwords: string[] = [];
    for (const u of toCreate) {
      const password = sharedPassword ?? generateTemporaryPassword();
      await prisma.user.create({
        data: {
          username: u.username,
          displayName: u.displayName,
          email: u.email,
          role: u.role,
          passwordHash: await hashPassword(password),
          mustChangePassword: true,
        },
      });
      passwords.push(`${u.username};${password}`);
    }
    await prisma.auditLog.create({
      data: {
        action: "USER_CREATED",
        entityType: "User",
        entityId: "import",
        details: { file: path.basename(file), created: toCreate.map((u) => u.username), skipped: users.length - toCreate.length },
      },
    });

    console.log(`Utenti creati: ${toCreate.length}; già presenti (saltati): ${users.length - toCreate.length}.`);
    if (toCreate.length > 0 && !sharedPassword) {
      const out = path.join(path.dirname(file), `${path.basename(file, path.extname(file))}-password.csv`);
      writeFileSync(out, `username;password temporanea\n${passwords.join("\n")}\n`, { mode: 0o600 });
      console.log(`Password temporanee in ${out}: contiene segreti, non va condiviso né messo in git.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
