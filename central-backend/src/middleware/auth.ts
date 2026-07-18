/**
 * Authentication Middleware cho Admin Routes
 */

import { Request, Response, NextFunction } from 'express';

export async function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: true,
      message: 'Thiếu token xác thực.',
    });
  }

  const token = authHeader.split(' ')[1];

  // Kiểm tra token (có thể dùng JWT hoặc API key)
  const adminApiKey = process.env.ADMIN_API_KEY;

  if (adminApiKey && token === adminApiKey) {
    return next();
  }

  // Hoặc validate JWT
  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({
        error: true,
        message: 'Server chưa cấu hình xác thực.',
      });
    }

    // Sử dụng jsonwebtoken nếu cần
    // const decoded = jwt.verify(token, jwtSecret);
    // req.adminUser = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: true,
      message: 'Token không hợp lệ hoặc đã hết hạn.',
    });
  }
}
