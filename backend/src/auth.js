import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

export function createAuth(config) {
  async function hashPassword(password) {
    return bcrypt.hash(password, config.BCRYPT_ROUNDS);
  }

  async function verifyPassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  function signToken(user) {
    return jwt.sign({ sub: user.id, email: user.email }, config.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: config.JWT_EXPIRES_IN,
    });
  }

  function verifyToken(token) {
    return jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
  }

  function authenticate(req, res, next) {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    try {
      const payload = verifyToken(token);
      if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
      req.user = { id: payload.sub, email: payload.email };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  return { hashPassword, verifyPassword, signToken, verifyToken, authenticate };
}
