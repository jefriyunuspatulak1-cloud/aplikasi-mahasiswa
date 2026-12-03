require("dotenv").config();

const express = require("express");
const mysql = require("mysql2/promise");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Tampilan web tersedia di /app
app.use("/app", express.static(path.join(__dirname, "public")));

// Koneksi database MySQL
const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    waitForConnections: true,
    connectionLimit: 10
});

// Halaman utama
app.get("/", (req, res) => {
    res.send("Aplikasi Data Mahasiswa Berbasis Cloud");
});

// Health check (dipakai saat pengujian dan monitoring di PaaS)
app.get("/health", (req, res) => {
    res.status(200).json({ status: "OK" });
});

// READ: Menampilkan semua mahasiswa
app.get("/mahasiswa", async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM mahasiswa");
        res.json(rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ pesan: "Gagal mengambil data mahasiswa" });
    }
});

// SEARCH: Mencari mahasiswa berdasarkan NIM atau nama
app.get("/cari", async (req, res) => {
    try {
        const keyword = req.query.keyword;

        if (!keyword) {
            return res.status(400).json({ pesan: "Masukkan NIM atau nama" });
        }

        const [rows] = await db.execute(
            `SELECT * FROM mahasiswa
             WHERE nim LIKE ? OR nama LIKE ?`,
            [`%${keyword}%`, `%${keyword}%`]
        );

        res.json(rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ pesan: "Gagal mencari data mahasiswa" });
    }
});

// CREATE: Menambahkan mahasiswa
app.post("/mahasiswa", async (req, res) => {
    try {
        const { nim, nama, prodi, semester, email } = req.body;

        if (
            !nim || !nama || !prodi ||
            semester === undefined || semester === "" ||
            !email
        ) {
            return res.status(400).json({ pesan: "Semua data harus diisi" });
        }

        if (!Number.isInteger(Number(semester)) || Number(semester) < 1) {
            return res.status(400).json({
                pesan: "Semester harus berupa angka positif"
            });
        }

        await db.execute(
            `INSERT INTO mahasiswa
             (nim, nama, prodi, semester, email)
             VALUES (?, ?, ?, ?, ?)`,
            [nim, nama, prodi, Number(semester), email]
        );

        res.status(201).json({ pesan: "Data mahasiswa berhasil ditambahkan" });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ pesan: "NIM sudah terdaftar" });
        }

        console.error(error.message);
        res.status(500).json({ pesan: "Gagal menambahkan data mahasiswa" });
    }
});

// UPDATE: Mengedit mahasiswa
app.put("/mahasiswa/:nim", async (req, res) => {
    try {
        const nim = req.params.nim;
        const { nama, prodi, semester, email } = req.body;

        const [cek] = await db.execute(
            "SELECT nim FROM mahasiswa WHERE nim = ?",
            [nim]
        );

        if (cek.length === 0) {
            return res.status(404).json({ pesan: "Mahasiswa tidak ditemukan" });
        }

        await db.execute(
            `UPDATE mahasiswa
             SET nama = COALESCE(?, nama),
                 prodi = COALESCE(?, prodi),
                 semester = COALESCE(?, semester),
                 email = COALESCE(?, email)
             WHERE nim = ?`,
            [
                nama ?? null,
                prodi ?? null,
                semester === undefined || semester === "" ? null : Number(semester),
                email ?? null,
                nim
            ]
        );

        res.json({ pesan: "Data mahasiswa berhasil diperbarui" });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ pesan: "Gagal memperbarui data mahasiswa" });
    }
});

// DELETE: Menghapus mahasiswa
app.delete("/mahasiswa/:nim", async (req, res) => {
    try {
        const [result] = await db.execute(
            "DELETE FROM mahasiswa WHERE nim = ?",
            [req.params.nim]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ pesan: "Mahasiswa tidak ditemukan" });
        }

        res.json({ pesan: "Data mahasiswa berhasil dihapus" });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ pesan: "Gagal menghapus data mahasiswa" });
    }
});

// Menjalankan server
async function startServer() {
    try {
        await db.query("SELECT 1");
        console.log("Database MySQL berhasil terhubung!");

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server berjalan pada port ${PORT}`);
        });
    } catch (error) {
        console.error("Koneksi database gagal:", error.message);
        process.exit(1);
    }
}

startServer();