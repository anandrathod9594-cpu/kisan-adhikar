import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("kisan.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mobile TEXT UNIQUE NOT NULL,
    aadhaar TEXT UNIQUE NOT NULL,
    role TEXT DEFAULT 'farmer',
    land_details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    documents TEXT,
    official_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS schemes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_en TEXT,
    title_hi TEXT,
    title_mr TEXT,
    description_en TEXT,
    description_hi TEXT,
    description_mr TEXT,
    eligibility TEXT,
    documents_required TEXT,
    link TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS rights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT,
    title_en TEXT,
    title_hi TEXT,
    title_mr TEXT,
    content_en TEXT,
    content_hi TEXT,
    content_mr TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed some data if empty
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  db.prepare("INSERT INTO users (name, mobile, aadhaar, role) VALUES (?, ?, ?, ?)").run("Admin", "9999999999", "123412341234", "admin");
  
  db.prepare(`INSERT INTO schemes (title_en, title_hi, title_mr, description_en, eligibility) VALUES (?, ?, ?, ?, ?)`).run(
    "PM-Kisan Samman Nidhi", 
    "पीएम-किसान सम्मान निधि", 
    "पीएम-किसान सन्मान निधी",
    "Income support of Rs. 6000/- per year to all landholding farmers' families.",
    "Small and marginal farmers with landholding."
  );

  db.prepare(`INSERT INTO schemes (title_en, title_hi, title_mr, description_en, eligibility) VALUES (?, ?, ?, ?, ?)`).run(
    "Pradhan Mantri Fasal Bima Yojana",
    "प्रधानमंत्री फसल बीमा योजना",
    "पंतप्रधान पीक विमा योजना",
    "Financial support to farmers suffering crop loss/damage arising out of unforeseen events.",
    "All farmers including sharecroppers and tenant farmers."
  );

  db.prepare(`INSERT INTO rights (category, title_en, title_hi, title_mr, content_en) VALUES (?, ?, ?, ?, ?)`).run(
    "Land",
    "Right to Land Ownership",
    "भूमि स्वामित्व का अधिकार",
    "जमीन मालकी हक्क",
    "Farmers have the right to own and cultivate their land without unlawful interference. This includes protection against forced acquisition without fair compensation."
  );

  db.prepare(`INSERT INTO rights (category, title_en, title_hi, title_mr, content_en) VALUES (?, ?, ?, ?, ?)`).run(
    "Water",
    "Right to Irrigation Water",
    "सिंचाई जल का अधिकार",
    "सिंचन पाण्याचा हक्क",
    "Farmers have the right to access water for irrigation purposes from public sources as per government regulations and local water distribution policies."
  );
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Routes
  app.post("/api/auth/register", (req, res) => {
    const { name, mobile, aadhaar, land_details } = req.body;
    try {
      const result = db.prepare("INSERT INTO users (name, mobile, aadhaar, land_details) VALUES (?, ?, ?, ?)").run(name, mobile, aadhaar, land_details);
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
      res.json(user);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.post("/api/auth/login", (req, res) => {
    const { mobile } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE mobile = ?").get(mobile);
    if (user) {
      res.json(user);
    } else {
      res.status(401).json({ error: "User not found" });
    }
  });

  app.get("/api/schemes", (req, res) => {
    const schemes = db.prepare("SELECT * FROM schemes ORDER BY created_at DESC").all();
    res.json(schemes);
  });

  app.get("/api/rights", (req, res) => {
    const rights = db.prepare("SELECT * FROM rights ORDER BY category").all();
    res.json(rights);
  });

  app.post("/api/complaints", (req, res) => {
    const { user_id, title, description, documents } = req.body;
    const result = db.prepare("INSERT INTO complaints (user_id, title, description, documents) VALUES (?, ?, ?, ?)").run(user_id, title, description, documents);
    res.json({ id: result.lastInsertRowid });
  });

  app.get("/api/complaints/:userId", (req, res) => {
    const complaints = db.prepare("SELECT * FROM complaints WHERE user_id = ? ORDER BY created_at DESC").all(req.params.userId);
    res.json(complaints);
  });

  app.get("/api/admin/users", (req, res) => {
    const users = db.prepare("SELECT * FROM users ORDER BY created_at DESC").all();
    res.json(users);
  });

  app.get("/api/admin/complaints", (req, res) => {
    const complaints = db.prepare("SELECT * FROM complaints ORDER BY created_at DESC").all();
    res.json(complaints);
  });

  app.put("/api/admin/complaints/:id/status", (req, res) => {
    const { status } = req.body;
    db.prepare("UPDATE complaints SET status = ? WHERE id = ?").run(status, req.params.id);
    res.json({ success: true });
  });

  app.post("/api/admin/schemes", (req, res) => {
    const { title_en, title_hi, title_mr, description_en, eligibility, link } = req.body;
    const result = db.prepare("INSERT INTO schemes (title_en, title_hi, title_mr, description_en, eligibility, link) VALUES (?, ?, ?, ?, ?, ?)").run(title_en, title_hi, title_mr, description_en, eligibility, link);
    res.json({ id: result.lastInsertRowid });
  });

  app.post("/api/admin/rights", (req, res) => {
    const { category, title_en, title_hi, title_mr, content_en } = req.body;
    const result = db.prepare("INSERT INTO rights (category, title_en, title_hi, title_mr, content_en) VALUES (?, ?, ?, ?, ?)").run(category, title_en, title_hi, title_mr, content_en);
    res.json({ id: result.lastInsertRowid });
  });

  app.delete("/api/admin/users/:id", (req, res) => {
    db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.put("/api/users/:id", (req, res) => {
    const { name, land_details } = req.body;
    db.prepare("UPDATE users SET name = ?, land_details = ? WHERE id = ?").run(name, land_details, req.params.id);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    res.json(user);
  });

  app.get("/api/admin/stats", (req, res) => {
    const farmers = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'farmer'").get() as any;
    const complaints = db.prepare("SELECT COUNT(*) as count FROM complaints").get() as any;
    const resolved = db.prepare("SELECT COUNT(*) as count FROM complaints WHERE status = 'resolved'").get() as any;
    res.json({ farmers: farmers.count, complaints: complaints.count, resolved: resolved.count });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
