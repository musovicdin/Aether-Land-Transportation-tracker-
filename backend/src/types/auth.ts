import type { CompanyRole } from '../models/companyMembership.js';

export type AuthContext = {
  userId: string;
  companyId: string;
  membershipId: string;
  role: CompanyRole;
  isPlatformAdmin: boolean;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      valid?: unknown;
    }
  }
}
