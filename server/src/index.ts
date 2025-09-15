import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import fs from "node:fs";
import routes from "./routes";
import { migrate, seedAdminAndDefaults } from "./db";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

migrate();
seedAdminAndDefaults();

app.use("/api", routes);

// Serve client if built
const clientDist = path.join(process.cwd(), "../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
