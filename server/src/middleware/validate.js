import { badRequest } from '../lib/errors.js';

// validate(schema) checks req.body; validate(schema, 'query') checks req.query.
// The parsed (cleaned, type-converted) value is stored on req.valid.
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(badRequest('Invalid input', details));
  }
  req.valid = result.data;
  next();
};
