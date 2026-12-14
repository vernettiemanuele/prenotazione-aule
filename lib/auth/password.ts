// Hash delle password con argon2id (SPEC §7). Le password non vanno mai registrate né loggate.
import { hash, verify } from "@node-rs/argon2";
import { randomInt } from "node:crypto";
import { MIN_PASSWORD_LENGTH } from "./password-policy";

export { MIN_PASSWORD_LENGTH };

// Parametri raccomandati OWASP per argon2id: m = 19 MiB, t = 2, p = 1.
const ARGON2_OPTIONS = {
  algorithm: 2, // Algorithm.Argon2id (enum const non importabile con isolatedModules)
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Hash di una password casuale, usato per uniformare i tempi di risposta quando l'utente non esiste.
let dummyHashPromise: Promise<string> | null = null;
export function dummyPasswordHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(generateTemporaryPassword());
  return dummyHashPromise;
}

// Alfabeto senza caratteri ambigui (0/O, 1/l/I) per password da dettare o copiare.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Password temporanea casuale (reset e primo avvio), sempre ≥ MIN_PASSWORD_LENGTH. */
export function generateTemporaryPassword(length = 14): string {
  const size = Math.max(length, MIN_PASSWORD_LENGTH);
  let out = "";
  for (let i = 0; i < size; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}
