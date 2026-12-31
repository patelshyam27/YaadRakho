import type { Request, Response, NextFunction } from 'express';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from '../lib/firebase-admin.ts';
import { isOwnerAdminEmail } from '../shared/admin.ts';

export interface AuthRequest extends Request {
  user?: VerifiedFirebaseUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
    return;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
    return;
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.user || !isOwnerAdminEmail(req.user.email)) {
    res.status(403).json({
      error: 'Forbidden: Admin access is restricted strictly to the owner account.',
    });
    return;
  }
  next();
};
