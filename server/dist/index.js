"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = __importDefault(require("node:fs"));
const routes_1 = __importDefault(require("./routes"));
const db_1 = require("./db");
dotenv_1.default.config();
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
(0, db_1.migrate)();
(0, db_1.seedAdminAndDefaults)();
app.use("/api", routes_1.default);
// Serve client if built
const clientDist = node_path_1.default.join(process.cwd(), "../client/dist");
if (node_fs_1.default.existsSync(clientDist)) {
    app.use(express_1.default.static(clientDist));
    app.get("*", (_req, res) => {
        res.sendFile(node_path_1.default.join(clientDist, "index.html"));
    });
}
const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
