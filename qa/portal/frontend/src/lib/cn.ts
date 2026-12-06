import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know the Draftly radius and type names to merge them correctly.
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      rounded: [{ rounded: ["ui", "card", "dialog", "control"] }],
      "font-size": [{ text: ["xs", "compact", "sm", "base", "lg", "xl", "2xl", "3xl"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
