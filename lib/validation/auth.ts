import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Inserisci lo username").max(100),
  password: z.string().min(1, "Inserisci la password").max(200),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Inserisci la password attuale").max(200),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `La nuova password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`)
      .max(200, "La nuova password è troppo lunga"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Le due password non coincidono",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "La nuova password deve essere diversa da quella attuale",
    path: ["newPassword"],
  });
