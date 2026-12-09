const jwt = require("jsonwebtoken");

// Protects routes by requiring a valid "Authorization: Bearer <token>" header.
// On success, attaches the decoded payload ({ id, email }) to req.user.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }

  try {
    const secret = process.env.JWT_SECRET || "dev_secret_do_not_use_in_production";
    const decoded = jwt.verify(token, secret);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { requireAuth };
