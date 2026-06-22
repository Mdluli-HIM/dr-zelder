import type { AppUserRole } from "./roles";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: AppUserRole;
      };
    }
  }
}

export {};
