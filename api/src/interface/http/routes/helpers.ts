import { Request } from "express";
import { z } from "zod";

/** Body fields first, then URL parameters: what is in the URL always wins over the body. */
export function input<S extends z.ZodType>(schema: S, req: Request): z.infer<S> {
  const body = req.body && typeof req.body === "object" ? (req.body as object) : {};
  return schema.parse({ ...body, ...req.params });
}
