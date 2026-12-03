import crypto from "crypto";

const TOKEN_SECRET = "dev-secret-change-this-in-production"; // move to an env var later

// --- Password hashing (scrypt is built into Node, no bcrypt install needed) ---

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const check = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(check, "hex"));
}

// --- Simple signed tokens (same idea as JWT, hand-rolled so no extra dependency) ---

export function createToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifyToken(token) {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  if (signature !== expected) return null;

  try {
    return JSON.parse(Buffer.from(body, "base64url").toString());
  } catch {
    return null;
  }
}

// Express middleware: reads "Authorization: Bearer <token>", attaches req.user
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);

  if (!payload) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  if (typeof payload.id !== "string") {
    // a session from the old in-memory version of the server: the account no longer exists
    return res.status(401).json({ error: "Your session is out of date. Please log out and log in again." });
  }
  req.user = payload; // { id, name, email, role }
  next();
}

// Express middleware: like requireAuth, but also checks role
export function requireRole(role) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (req.user.role !== role) {
        return res.status(403).json({ error: `Requires ${role} role` });
      }
      next();
    });
  };
}
