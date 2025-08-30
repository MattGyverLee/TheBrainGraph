export class TheBrainError extends Error {
  constructor(
    message: string,
    public code: string = 'THEBRAIN_ERROR',
    public statusCode: number = 500
  ) {
    super(message);
    this.name = 'TheBrainError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends TheBrainError {
  constructor(message: string, public field?: string) {
    super(message, 'VALIDATION_ERROR', 400);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends TheBrainError {
  constructor(message: string) {
    super(message, 'NOT_FOUND', 404);
    this.name = 'NotFoundError';
  }
}

export class RateLimitError extends TheBrainError {
  constructor(message: string) {
    super(message, 'RATE_LIMIT_EXCEEDED', 429);
    this.name = 'RateLimitError';
  }
}

export class CacheError extends TheBrainError {
  constructor(message: string, cause?: Error) {
    super(message, 'CACHE_ERROR', 500);
    this.name = 'CacheError';
    if (cause) {
      this.stack += '\nCaused by: ' + cause.stack;
    }
  }
}

export class DatabaseError extends TheBrainError {
  constructor(message: string, cause?: Error) {
    super(message, 'DATABASE_ERROR', 500);
    this.name = 'DatabaseError';
    if (cause) {
      this.stack += '\nCaused by: ' + cause.stack;
    }
  }
}

export function isTheBrainError(error: any): error is TheBrainError {
  return error instanceof TheBrainError;
}

export function handleError(error: any): { status: number; message: string; code?: string } {
  if (isTheBrainError(error)) {
    return {
      status: error.statusCode,
      message: error.message,
      code: error.code,
    };
  }

  // Handle known error types
  if (error.code === 'ECONNREFUSED') {
    return {
      status: 503,
      message: 'Service unavailable - connection refused',
      code: 'SERVICE_UNAVAILABLE',
    };
  }

  if (error.code === 'ENOTFOUND') {
    return {
      status: 503,
      message: 'Service unavailable - host not found',
      code: 'SERVICE_UNAVAILABLE',
    };
  }

  if (error.code === 'ETIMEDOUT') {
    return {
      status: 504,
      message: 'Request timeout',
      code: 'TIMEOUT',
    };
  }

  // Default to internal server error
  return {
    status: 500,
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
  };
}