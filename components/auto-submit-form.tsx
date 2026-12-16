"use client";

import type { FormHTMLAttributes } from "react";

/**
 * Form GET che si invia da solo quando cambia un campo (filtri, data).
 * Il pulsante di invio resta per chi naviga da tastiera o senza JavaScript.
 */
export function AutoSubmitForm(props: FormHTMLAttributes<HTMLFormElement>) {
  return <form method="get" onChange={(e) => e.currentTarget.requestSubmit()} {...props} />;
}
