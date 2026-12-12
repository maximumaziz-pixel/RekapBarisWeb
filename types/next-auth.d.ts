import 'next-auth';
import { UserRole } from '@prisma/client';

declare module 'next-auth' {
  interface User {
    role?: UserRole;
    isVerified?: boolean;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      isVerified: boolean;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      phone?: string | null;
      institution?: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    role?: UserRole;
    isVerified?: boolean;
    phone?: string | null;
    institution?: string | null;
  }
}
