import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import { AppError } from "./errors";

type Ctx = { params: Promise<Record<string, string>> };

/** Wraps a handler: { ok: true, data } on success, { ok: false, error: { code, message, details } } on failure. */
export const route =
  (fn: (req: Request, params: Record<string, string>) => Promise<unknown>) =>
  async (req: Request, ctx: Ctx) => {
    try {
      return NextResponse.json({ ok: true, data: await fn(req, (await ctx?.params) ?? {}) });
    } catch (e) {
      if (e instanceof ZodError)
        return NextResponse.json(
          { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid input", details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } },
          { status: 400 },
        );
      if (e instanceof AppError)
        return NextResponse.json({ ok: false, error: { code: e.code, message: e.message, details: e.details ?? null } }, { status: e.status });
      console.error(e);
      return NextResponse.json({ ok: false, error: { code: "INTERNAL", message: "Unexpected server error" } }, { status: 500 });
    }
  };

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    const text = await req.text();
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new AppError("Request body must be valid JSON", "INVALID_JSON");
  }
  return schema.parse(raw);
}

export function query<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  return schema.parse(Object.fromEntries(new URL(req.url).searchParams));
}
