import type { ErrorRequestHandler, RequestHandler } from "express";

/** Throw this from a route to answer with a status and a message for the user. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Problems with single form fields, by field name. */
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found." });
};

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, fields: error.fields });
    return;
  }
  // Express's own errors, such as broken JSON or a request that is too large.
  if (error?.expose && error.status >= 400 && error.status < 500) {
    res.status(error.status).json({
      error: error.status === 413 ? "This is too large to send." : "This request couldn't be read.",
    });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};
