// AppError is an error WE throw on purpose, for example "Product not found".
// It carries a message, an HTTP status code, and optional extra details.
export class AppError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 400, details?: unknown) {
    super(message); // the normal Error message
    this.status = status; // 404, 401, 409 ...
    this.details = details; // for example a list of wrong form fields
  }
}
