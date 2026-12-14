// Configurazione Auth.js (SPEC §7, §9).
// Fase attuale: solo provider Credentials. Il provider Google si aggiungerà a `providers`
// (con l'adapter Prisma e il modello Account già presente nello schema) senza toccare il resto:
// l'app legge sempre l'utente dal database tramite lib/auth/session.ts, non dal token.
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticateWithPassword } from "@/lib/auth/login";
import { clientIpFromHeaders } from "@/lib/auth/rate-limit";
import { loginSchema } from "@/lib/validation/auth";

class InvalidCredentials extends CredentialsSignin {
  code = "invalid";
}

class TooManyAttempts extends CredentialsSignin {
  code = "blocked";
}

const EIGHT_HOURS = 8 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  // L'app gira dietro un reverse proxy nostro (Caddy) che imposta l'host corretto.
  trustHost: true,
  session: {
    strategy: "jwt",
    // Scadenza per inattività: il cookie viene rinnovato a ogni richiesta (proxy.ts) e scade dopo 8 ore senza attività.
    maxAge: EIGHT_HOURS,
    updateAge: 0,
  },
  pages: {
    signIn: "/login",
  },
  logger: {
    // Le credenziali errate sono un evento normale, già registrato nell'AuditLog: non è un errore del server.
    error(error) {
      if (error instanceof CredentialsSignin) return;
      console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: {
        username: { label: "Username" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) throw new InvalidCredentials();

        const result = await authenticateWithPassword(
          parsed.data.username,
          parsed.data.password,
          clientIpFromHeaders(request.headers),
        );
        if (!result.ok) throw result.reason === "blocked" ? new TooManyAttempts() : new InvalidCredentials();

        return { id: result.user.id, name: result.user.displayName };
      },
    }),
  ],
  callbacks: {
    // Nel token resta solo l'id: ruolo, stato attivo e cambio password si leggono sempre dal DB.
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
