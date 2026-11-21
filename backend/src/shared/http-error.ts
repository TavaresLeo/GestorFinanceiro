/**
 * Erro de domínio com status HTTP explícito. Services/controllers lançam
 * HttpError; o error handler global converte em resposta JSON padronizada.
 */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown): HttpError {
    return new HttpError(400, message, 'bad_request', details);
  }

  static unauthorized(message = 'Não autorizado'): HttpError {
    return new HttpError(401, message, 'unauthorized');
  }

  static notFound(message = 'Recurso não encontrado'): HttpError {
    return new HttpError(404, message, 'not_found');
  }

  static conflict(message: string): HttpError {
    return new HttpError(409, message, 'conflict');
  }
}
