/**
 * Minimal class-name joiner.
 *
 * Deliberately not `clsx` + `tailwind-merge`: two more dependencies to resolve
 * conflicting utilities that this codebase avoids by construction — component
 * variants own their colour and spacing utilities, and callers extend via
 * `className` for layout only.
 */
export type ClassValue = string | number | null | false | undefined | ClassValue[];

export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  const walk = (v: ClassValue) => {
    if (!v && v !== 0) return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    out.push(String(v));
  };
  inputs.forEach(walk);
  return out.join(" ").replace(/\s+/g, " ").trim();
}
