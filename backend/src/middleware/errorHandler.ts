import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { logger } from '../config/logger';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = res.locals.requestId as string | undefined;

  let statusCode = 500;
  let message = 'Internal server error';
  let errors: Array<{ field?: string; message: string }> | undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid identifier format for field "${err.path}"`;
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = 'Database validation failed';
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: number; keyValue?: Record<string, unknown> }).code;
    if (code === 11000) {
      statusCode = 409;
      const keys = Object.keys((err as { keyValue?: Record<string, unknown> }).keyValue || {});
      message = keys.length
        ? `A record with this ${keys.join(', ')} already exists`
        : 'Duplicate resource conflict';
    }
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON request payload';
  }

  if (statusCode >= 500) {
    logger.error(
      {
        err,
        requestId,
        method: req.method,
        path: req.originalUrl,
        userId: req.user?.id,
      },
      'Unhandled server error'
    );
  } else {
    logger.warn(
      {
        statusCode,
        message,
        requestId,
        method: req.method,
        path: req.originalUrl,
      },
      'Request error'
    );
  }

  const responseBody: Record<string, unknown> = {
    success: false,
    message: statusCode >= 500 && env.isProd ? 'Internal server error' : message,
    requestId,
  };
  if (errors && errors.length > 0) {
    responseBody.errors = errors;
  }

  return res.status(statusCode).json(responseBody);
}
