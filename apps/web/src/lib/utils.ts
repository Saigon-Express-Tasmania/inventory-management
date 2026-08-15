import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Referenced by components.json's "utils" alias -- shadcn-generated
// components (added later via `npx shadcn add`) expect this to exist.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
