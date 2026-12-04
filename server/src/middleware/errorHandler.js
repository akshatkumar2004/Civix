import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  const errors = err.errors;
  const isProduction = (process.env.NODE_ENV || env.NODE_ENV) === 'production';

  if (err.code === 11000) {
    statusCode = 409;
    message = 'Duplicate resource conflict';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid resource identifier';
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Image exceeds the 5MB size limit';
    } else if (
      err.code === 'LIMIT_FILE_COUNT' ||
      err.code === 'LIMIT_UNEXPECTED_FILE'
    ) {
      message = 'A complaint can have at most 3 photos';
    } else {
      message = 'File upload failed';
    }
  }

  const payload = {
    success: false,
    message:
      statusCode === 500 && isProduction ? 'Internal server error' : message,
  };

  if (errors) {
    payload.errors = errors;
  }

  if (!isProduction && statusCode >= 500 && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

