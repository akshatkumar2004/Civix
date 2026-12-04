import { AppError } from '../utils/AppError.js';

export function validate(schemas) {
  return (req, _res, next) => {
    const errors = [];

    for (const target of ['body', 'params', 'query']) {
      if (!schemas[target]) continue;

      const parsed = schemas[target].safeParse(req[target]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            location: target,
            field: issue.path.join('.') || target,
            message: issue.message,
          });
        }
      } else {
        req[target] = parsed.data;
      }
    }

    if (errors.length > 0) {
      return next(new AppError('Validation failed', 400, errors));
    }

    return next();
  };
}

