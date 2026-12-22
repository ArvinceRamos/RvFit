"use client";

import { useEffect, useRef, useState } from "react";
import type { MissingFields } from "@/lib/target-fields";

// Marks missing answers after a first try, and moves to the first one. A mark goes away once its field
// is filled. Put `ref` on the form. A text box is marked with aria-invalid, a group of choices with data-missing.
export function useMissingFields<T extends HTMLElement, F extends Partial<Record<string, string>> = MissingFields>(missing: F) {
  const ref = useRef<T>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (tries === 0) return;
    const first = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-missing] input, [data-missing] button');
    // Centred, so the sticky header never covers it.
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "center" });
  }, [tries]);

  return {
    ref,
    errors: (tries > 0 ? missing : {}) as F,
    /** True when nothing is missing. Otherwise the fields are marked. */
    complete(): boolean {
      if (Object.keys(missing).length === 0) return true;
      setTries((count) => count + 1);
      return false;
    },
  };
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <span className="mt-1 block font-semibold text-danger" id={id}>{message}</span>;
}

/** Props for the fieldset of a group of choices, with its FieldError inside. */
export function groupError(id: string, message?: string) {
  return message ? { "aria-describedby": id, "data-missing": true } : {};
}
