import * as React from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-md border bg-surface px-3 text-base text-content placeholder:text-content-tertiary " +
  "transition-[border-color,box-shadow] duration-150 ease-out " +
  "focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/12 " +
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-content-tertiary";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(({ className, invalid, ...props }, ref) => (
  <input
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(control, "h-10", invalid ? "border-danger focus:border-danger focus:ring-danger/12" : "border-line-strong", className)}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(({ className, invalid, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(control, "min-h-[7rem] resize-y py-2.5 leading-relaxed", invalid ? "border-danger focus:border-danger focus:ring-danger/12" : "border-line-strong", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }
>(({ className, invalid, ...props }, ref) => (
  <select
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(control, "h-10 appearance-none pr-9", invalid ? "border-danger" : "border-line-strong", className)}
    style={{
      backgroundImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%23818999' stroke-width='1.75' stroke-linecap='round'%3E%3Cpath d='M6 8l4 4 4-4'/%3E%3C/svg%3E\")",
      backgroundRepeat: "no-repeat",
      backgroundPosition: "right 0.6rem center",
      backgroundSize: "1.1rem",
    }}
    {...props}
  />
));
Select.displayName = "Select";

export function Label({ className, required, ...props }: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label className={cn("mb-1.5 block text-sm font-semibold text-content", className)} {...props}>
      {props.children}
      {required && <span className="ml-0.5 text-accent" aria-hidden="true">*</span>}
    </label>
  );
}

/** Field wrapper that renders either help text or an error, never both. */
export function Field({
  label, htmlFor, required, error, help, children, className,
}: {
  label?: string; htmlFor?: string; required?: boolean;
  error?: string | null; help?: string;
  children: React.ReactNode; className?: string;
}) {
  return (
    <div className={className}>
      {label && <Label htmlFor={htmlFor} required={required}>{label}</Label>}
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm text-danger">
          <svg viewBox="0 0 16 16" className="mt-0.5 size-3.5 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm0 3.25a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0V5A.75.75 0 018 4.25zM8 10a1 1 0 110 2 1 1 0 010-2z" />
          </svg>
          {error}
        </p>
      ) : help ? (
        <p className="mt-1.5 text-sm text-content-tertiary">{help}</p>
      ) : null}
    </div>
  );
}
