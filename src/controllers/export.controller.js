const archiver = require("archiver");
const { generarCSVBaseDeDatos } = require("../services/export.service");
const { exportarImagenesPorCarpeta } = require("../services/storage.service");

// =========================
// 📄 EXPORTAR SOLO CSV
// =========================
const exportarTodosCSV = async (req, res) => {
  try {
    const archive = archiver("zip", { zlib: { level: 9 } });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=csv-gorrioncito.zip"
    );

    archive.pipe(res);

    // 👇 SOLO UN CSV
    const csv = await generarCSVBaseDeDatos();

    archive.append(csv, {
      name: "BaseDeDatosGorrioncito.csv"
    });

    await archive.finalize();
  } catch (err) {
    console.error("Error exportando CSV:", err);
    res.status(500).json({ error: err.message });
  }
};

// =========================
// 📦 BACKUP COMPLETO
// =========================
const exportarBaseDeDatosGorrioncito = async (req, res) => {
  try {
    const archive = archiver("zip", { zlib: { level: 9 } });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=BaseDeDatosGorrioncito.zip"
    );

    archive.pipe(res);

    // 👇 SOLO UN CSV
    const csv = await generarCSVBaseDeDatos();

    archive.append(csv, {
      name: "csv/BaseDeDatosGorrioncito.csv"
    });

    // 🖼️ IMÁGENES
    await exportarImagenesPorCarpeta("producto", archive);
    await exportarImagenesPorCarpeta("categoria", archive);
    await exportarImagenesPorCarpeta("marca", archive);

    await archive.finalize();
  } catch (err) {
    console.error("Error exportando backup completo:", err);
    res.status(500).json({ error: err.message });
  }
};

module.exports = {
  exportarTodosCSV,
  exportarBaseDeDatosGorrioncito
};