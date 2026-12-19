
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthUser {
  id: string;
  email: string;
  role: "ADMIN" | "TECHNICIAN";
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  const bearerToken =
    authHeader?.startsWith("Bearer ")
      ? authHeader.substring(7).trim()
      : null;

  const token = bearerToken || req.cookies?.opswise_session;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Please log in to continue."
    });
  }

  try {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET is missing");
    }

    const decoded = jwt.verify(token, secret) as AuthUser;

    if (
      !decoded.id ||
      !decoded.email ||
      !["ADMIN", "TECHNICIAN"].includes(decoded.role)
    ) {
      throw new Error("Invalid token payload");
    }

    res.locals.authUser = decoded;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please log in again."
    });
  }
}

export function requireRole(role: AuthUser["role"]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (res.locals.authUser?.role !== role) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource."
      });
    }

    next();
  };
}
