import { ZodError } from "zod";

export class AppError extends Error {
  constructor(message: string, public status = 400, public fieldErrors?: Record<string, string>) {
    super(message);
  }
}
export class ForbiddenError extends AppError {
  constructor(msg = "You do not have permission to perform this action.") {
    super(msg, 403);
  }
}
export class NotFoundError extends AppError {
  constructor(msg = "Record not found.") {
    super(msg, 404);
  }
}

export type ActionResult<T = unknown> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function toResult(e: unknown): ActionResult<never> {
  if (e instanceof AppError) return { ok: false, error: e.message, fieldErrors: e.fieldErrors };
  if (e instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const i of e.issues) fieldErrors[i.path.join(".")] ??= i.message;
    return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
  }
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return { ok: false, error: "A record with these details already exists." };
  if (code === "P2025") return { ok: false, error: "Record not found or was changed by someone else." };
  if ((e as { digest?: string })?.digest?.startsWith("NEXT_")) throw e; // let redirect/notFound propagate
  // Never log request bodies or PII — only the error type/message.
  console.error("[action-error]", (e as Error)?.name, (e as Error)?.message?.slice(0, 300));
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function safe<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (e) {
    return toResult(e);
  }
}
