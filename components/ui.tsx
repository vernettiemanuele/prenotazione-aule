// Componenti di base condivisi, secondo le "Fondamenta" delle bozze grafiche.
// Campi sempre con etichetta, aiuto ed errori collegati via aria-describedby; bersagli ≥ 44 px.
import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

// --- Pulsanti -------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "danger" | "danger-outline" | "ghost";
type ButtonSize = "md" | "lg" | "sm";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800",
  secondary: "border border-control bg-white text-brand-700 hover:bg-subtle",
  danger: "bg-danger text-white hover:bg-danger-ink",
  "danger-outline": "border border-danger-line bg-white text-danger-ink hover:bg-busy-bg",
  ghost: "text-brand-700 hover:bg-subtle",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-10 px-4 text-sm",
  md: "h-11 px-4 text-[15px]",
  lg: "h-12 px-5 text-base",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = "") {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${extra}`.trim();
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

// --- Campi ----------------------------------------------------------------

const CONTROL =
  "block w-full rounded-md border border-control bg-white px-3 text-[15px] text-ink focus:border-brand-700 aria-invalid:border-danger-line";

function describedBy(id: string, hint?: ReactNode, errors?: string[]) {
  return [hint ? `${id}-aiuto` : null, errors?.length ? `${id}-errore` : null].filter(Boolean).join(" ") || undefined;
}

function FieldShell({
  id,
  label,
  hint,
  errors,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  errors?: string[];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink-soft">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-aiuto`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
      {errors?.length ? (
        <p id={`${id}-errore`} className="text-[13px] font-medium text-danger-ink">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

type FieldProps = { label: ReactNode; name: string; errors?: string[]; hint?: ReactNode };

export function TextField({
  label,
  name,
  errors,
  hint,
  id,
  className = "",
  ...input
}: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const fieldId = id ?? name;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} errors={errors}>
      <input
        id={fieldId}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, errors)}
        className={`${CONTROL} h-11 ${className}`}
        {...input}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  name,
  errors,
  hint,
  id,
  className = "",
  children,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const fieldId = id ?? name;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} errors={errors}>
      <select
        id={fieldId}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, errors)}
        className={`${CONTROL} h-11 ${className}`}
        {...select}
      >
        {children}
      </select>
    </FieldShell>
  );
}

// --- Messaggi ---------------------------------------------------------------

const ALERTS = {
  error: { className: "border-busy-line bg-busy-bg text-busy-ink", Icon: AlertIcon },
  success: { className: "border-free-line bg-free-bg text-free-ink", Icon: CheckIcon },
  info: { className: "border-brand-100 bg-brand-50 text-brand-800", Icon: InfoIcon },
  warning: { className: "border-pending-line bg-pending-bg text-pending-ink", Icon: AlertIcon },
} as const;

export function Alert({ kind, children }: { kind: keyof typeof ALERTS; children: ReactNode }) {
  const { className, Icon } = ALERTS[kind];
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm ${className}`}
    >
      <Icon size={18} className="mt-px flex-none" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// --- Contenitori --------------------------------------------------------------

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-lg border border-line bg-white ${className}`}>{children}</div>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-[15px] text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{children}</h2>;
}

// Compatibilità con il codice della fase 1.
export const primaryButton = buttonClass("primary", "lg");
