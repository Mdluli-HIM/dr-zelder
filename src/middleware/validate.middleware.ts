import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { HttpError } from "../utils/http-error";

type ValidationSchema = {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
};

export function validate(schema: ValidationSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (schema.body) {
      const result = schema.body.safeParse(req.body);

      if (!result.success) {
        throw new HttpError(
          400,
          JSON.stringify(result.error.flatten().fieldErrors),
        );
      }

      req.body = result.data;
    }

    if (schema.params) {
      const result = schema.params.safeParse(req.params);

      if (!result.success) {
        throw new HttpError(
          400,
          JSON.stringify(result.error.flatten().fieldErrors),
        );
      }

      req.params = result.data;
    }

    if (schema.query) {
      const result = schema.query.safeParse(req.query);

      if (!result.success) {
        throw new HttpError(
          400,
          JSON.stringify(result.error.flatten().fieldErrors),
        );
      }

      req.query = result.data;
    }

    next();
  };
}
