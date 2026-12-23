// Prints a random 32-byte key (base64) for ADMIN_ENCRYPTION_KEY. Usage (Windows CMD, from api): npm run admin:key
// Copy the line into api\.env and into Render > Environment. Never share it, never commit it.
console.log(require("node:crypto").randomBytes(32).toString("base64"));
