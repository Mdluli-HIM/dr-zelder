import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { AppUserRole } from "../types/roles";

export type AccessTokenPayload = {
  sub: string;
  email: string;
  role: AppUserRole;
};

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
}
