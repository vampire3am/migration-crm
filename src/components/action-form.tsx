"use client";
import * as React from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/errors";

export function useAction<T = unknown>(
  action: (prev: unknown, fd: FormData) => Promise<ActionResult<T>>,
  opts?: { onSuccess?: (data?: T) => void; successMsg?: string },
) {
  const [state, formAction, pending] = React.useActionState(async (prev: ActionResult<T> | null, fd: FormData) => {
    const res = await action(prev, fd);
    if (!res) return res;
    if (res.ok) {
      if (opts?.successMsg || typeof res.data === "string" || res.message) {
        toast.success(opts?.successMsg || res.message || (typeof res.data === "string" ? res.data : "Saved."));
      }
      opts?.onSuccess?.(res.data);
    } else {
      toast.error(res.error);
    }
    return res;
  }, null);

  return { state, formAction, pending, errors: state && !state.ok ? state.fieldErrors : undefined };
}

export async function runAction<T = unknown>(
  fn: () => Promise<ActionResult<T>>,
  successMsg?: string,
): Promise<ActionResult<T>> {
  const res = await fn();
  if (res.ok) {
    if (successMsg || typeof res.data === "string" || res.message) {
      toast.success(successMsg || res.message || (typeof res.data === "string" ? res.data : "Done."));
    }
  } else {
    toast.error(res.error);
  }
  return res;
}
