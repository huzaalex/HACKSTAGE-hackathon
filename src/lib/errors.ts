export class AppError extends Error {
  constructor(
    message: string,
    public code = "BAD_REQUEST",
    public status = 400,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(`${what} not found`, "NOT_FOUND", 404);
