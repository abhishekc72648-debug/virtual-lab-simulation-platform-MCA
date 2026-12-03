// Reads server/.env (if it exists) into process.env, without any extra package.
// Lines look like:  MONGODB_URI=mongodb+srv://...   Lines starting with # are comments.
// A value that is already set in the real environment wins over the file.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), ".env");

if (fs.existsSync(file)) {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); // Notepad adds an invisible marker
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith("#")) continue;
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}
