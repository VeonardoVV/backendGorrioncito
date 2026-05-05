const path = require("path");
const fs = require("fs");
const unzipper = require("unzipper");

const {
  limpiarExcelKeyFacil,
  limpiarProductoKeyFacilCSV,
  eliminarDuplicadosDescripcion,
  prepararProductosParaInsercion,
  insertarProductosEnDB,
} = require("../services/import");

const {
  procesarImagenesDirectorio,
} = require("../services/import/product-from-directory.service");

// --------------------------------------------------------------
// ─── Importar Excel/CSV de Keyfacil ───────────────────────────
// --------------------------------------------------------------
const importExcelKeyFacil = async (req, res) => {
  try {
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: "No se envió archivo" });
    }

    const esValido =
      file.originalname.endsWith(".xlsx") ||
      file.originalname.endsWith(".xls")  ||
      file.originalname.endsWith(".csv");

    if (!esValido) {
      return res.status(400).json({
        error: "El archivo debe ser un Excel (.xlsx, .xls) o CSV (.csv)",
      });
    }

    console.log("📥 Archivo recibido:", file.originalname);

    const resultadoExcel = await limpiarExcelKeyFacil(file.path);
    fs.unlinkSync(file.path);
    console.log("📊 Paso 1 completado (archivo limpio)");

    const resultadoCSV = await limpiarProductoKeyFacilCSV();
    console.log("🧹 Paso 2 completado (CSV refinado)");

    const resultadoDuplicados = await eliminarDuplicadosDescripcion();
    console.log("🧼 Paso 3 completado (duplicados eliminados)");

    const resultadoPreparacion = await prepararProductosParaInsercion();
    console.log("🚀 Paso 4 completado (preparación lista)");

    const resultadoInsercion = await insertarProductosEnDB();
    console.log("💾 Paso 5 completado (insertado en DB)");

    return res.json({
      mensaje: "Importación completa (archivo → limpieza → dedupe → DB)",
      excel: resultadoExcel,
      csv: resultadoCSV,
      duplicados: resultadoDuplicados,
      preparacion: resultadoPreparacion,
      insercion: resultadoInsercion,
    });

  } catch (error) {
    console.error("❌ Error en importExcelKeyFacil:", error);
    return res.status(500).json({
      error: "Error al procesar el archivo",
      detalle: error.message,
    });
  }
};

// --------------------------------------------------------------
// ─── Importar directorio BaseDeDatosGorrioncito (ZIP) ─────────
// --------------------------------------------------------------
const importDirectorio = async (req, res) => {
  let carpetaDestino = null;

  try {
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: "No se envió archivo" });
    }

    if (!file.originalname.startsWith("BaseDeDatosGorrioncito")) {
      return res.status(400).json({
        error: "El archivo debe iniciar con 'BaseDeDatosGorrioncito'",
      });
    }

    carpetaDestino = path.join("uploads", Date.now().toString());
    fs.mkdirSync(carpetaDestino, { recursive: true });

    // ── Descomprimir ZIP ────────────────────────────────────────────────────
    await fs
      .createReadStream(file.path)
      .pipe(unzipper.Extract({ path: carpetaDestino }))
      .promise();

    fs.unlinkSync(file.path);
    console.log("📦 ZIP descomprimido en:", carpetaDestino);

    // ── Buscar Excel o CSV dentro del ZIP ───────────────────────────────────
    const archivos = fs.readdirSync(carpetaDestino);
    const archivoData = archivos.find((f) => /\.(xlsx|xls|csv)$/i.test(f));

    if (!archivoData) {
      fs.rmSync(carpetaDestino, { recursive: true, force: true });
      return res.status(400).json({ error: "No se encontró Excel o CSV dentro del ZIP" });
    }

    const rutaArchivo = path.join(carpetaDestino, archivoData);
    console.log("📄 Archivo de datos encontrado:", archivoData);

    // ── 1-5: Procesar datos ─────────────────────────────────────────────────
    const resultadoExcel = await limpiarExcelKeyFacil(rutaArchivo);
    console.log("📊 Paso 1 completado (archivo limpio)");

    const resultadoCSV = await limpiarProductoKeyFacilCSV();
    console.log("🧹 Paso 2 completado (CSV refinado)");

    const resultadoDuplicados = await eliminarDuplicadosDescripcion();
    console.log("🧼 Paso 3 completado (duplicados eliminados)");

    const resultadoPreparacion = await prepararProductosParaInsercion();
    console.log("🚀 Paso 4 completado (preparación lista)");

    const resultadoInsercion = await insertarProductosEnDB();
    console.log("💾 Paso 5 completado (insertado en DB)");

    // ── 6: Subir imágenes al bucket ─────────────────────────────────────────
    const resultadoImagenes = await procesarImagenesDirectorio(carpetaDestino);
    console.log("🖼️  Paso 6 completado (imágenes subidas)");

    fs.rmSync(carpetaDestino, { recursive: true, force: true });

    return res.json({
      mensaje: "Importación completa (ZIP → datos → imágenes → DB)",
      excel: resultadoExcel,
      csv: resultadoCSV,
      duplicados: resultadoDuplicados,
      preparacion: resultadoPreparacion,
      insercion: resultadoInsercion,
      imagenes: resultadoImagenes,
    });

  } catch (error) {
    console.error("❌ Error en importDirectorio:", error);

    // Limpiar carpeta temporal si algo falló
    if (carpetaDestino && fs.existsSync(carpetaDestino)) {
      fs.rmSync(carpetaDestino, { recursive: true, force: true });
    }

    return res.status(500).json({
      error: "Error al procesar el directorio",
      detalle: error.message,
    });
  }
};

module.exports = { importExcelKeyFacil, importDirectorio };