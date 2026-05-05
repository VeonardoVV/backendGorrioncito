const fs = require("fs");
const path = require("path");
const { supabase } = require("../../config/supabase");

const BUCKET = "imagenes";

// ─────────────────────────────────────────────
// INFERIR MIME TYPE
// ─────────────────────────────────────────────
const inferirMime = (nombre) => {
  const mimes = {
    ".jpg":  "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png":  "image/png",
    ".webp": "image/webp",
    ".gif":  "image/gif",
    ".svg":  "image/svg+xml",
  };
  return mimes[path.extname(nombre).toLowerCase()] || "application/octet-stream";
};

// ─────────────────────────────────────────────
// LIMPIAR Y CREAR CARPETA EN BUCKET
// ─────────────────────────────────────────────
const limpiarYCrearCarpetaBucket = async (carpetaBucket) => {
  const errores = [];

  const { data: archivos, error: errorListar } = await supabase.storage
    .from(BUCKET)
    .list(carpetaBucket, { limit: 10000 });

  if (errorListar) {
    errores.push(`Error al listar ${carpetaBucket}: ${errorListar.message}`);
    return errores;
  }

  if (archivos && archivos.length > 0) {
    const rutas = archivos.map((f) => `${carpetaBucket}/${f.name}`);
    const LOTE = 1000;
    for (let i = 0; i < rutas.length; i += LOTE) {
      const { error } = await supabase.storage.from(BUCKET).remove(rutas.slice(i, i + LOTE));
      if (error) errores.push(`Error al eliminar en ${carpetaBucket}: ${error.message}`);
    }
  }

  const { error: errorKeep } = await supabase.storage
    .from(BUCKET)
    .upload(`${carpetaBucket}/.keep`, new Uint8Array(0), {
      contentType: "application/octet-stream",
      upsert: true,
    });

  if (errorKeep) errores.push(`Error al crear carpeta ${carpetaBucket}: ${errorKeep.message}`);

  return errores;
};

// ─────────────────────────────────────────────
// SUBIR IMÁGENES AL BUCKET
// ─────────────────────────────────────────────
const subirImagenes = async (carpetaImagenesLocal, carpetaBucket) => {
  const resultado = { subidas: 0, omitidas: 0, errores: [] };

  if (!fs.existsSync(carpetaImagenesLocal)) {
    resultado.errores.push(`Carpeta local no encontrada: ${carpetaImagenesLocal}`);
    return resultado;
  }

  const archivosLocales = fs.readdirSync(carpetaImagenesLocal);

  for (const nombreArchivo of archivosLocales) {
    const rutaCompleta = path.join(carpetaImagenesLocal, nombreArchivo);

    // Saltar si es directorio
    if (fs.statSync(rutaCompleta).isDirectory()) continue;

    const contenido = fs.readFileSync(rutaCompleta);

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(`${carpetaBucket}/${nombreArchivo}`, contenido, {
        contentType: inferirMime(nombreArchivo),
        upsert: true,
      });

    if (error) {
      resultado.errores.push(`Error al subir ${nombreArchivo}: ${error.message}`);
      resultado.omitidas++;
    } else {
      resultado.subidas++;
    }
  }

  return resultado;
};

// ─────────────────────────────────────────────
// PROCESAR IMÁGENES DEL DIRECTORIO BASE
// Limpia bucket y sube imágenes de categoria/, marca/, producto/
// ─────────────────────────────────────────────
const procesarImagenesDirectorio = async (directorioBase) => {
  const carpetas = ["categoria", "marca", "producto"];
  const resultado = {};

  // Limpiar y recrear carpetas en bucket
  console.log("⏳ Limpiando bucket...");
  for (const carpeta of carpetas) {
    const errores = await limpiarYCrearCarpetaBucket(carpeta);
    if (errores.length) console.warn(`⚠️ Errores limpiando ${carpeta}:`, errores);
  }
  console.log("✅ Bucket limpio");

  // Subir imágenes
  console.log("⏳ Subiendo imágenes...");
  for (const carpeta of carpetas) {
    const carpetaLocal = path.join(directorioBase, carpeta);
    console.log(`   📁 Subiendo imágenes de: ${carpeta}`);
    resultado[carpeta] = await subirImagenes(carpetaLocal, carpeta);
    console.log(`   ✅ ${resultado[carpeta].subidas} subidas | ⚠️ ${resultado[carpeta].omitidas} omitidas`);
    if (resultado[carpeta].errores.length) console.warn("   ❌", resultado[carpeta].errores);
  }
  console.log("🎉 Imágenes procesadas");

  return resultado;
};

module.exports = {
  subirImagenes,
  limpiarYCrearCarpetaBucket,
  procesarImagenesDirectorio,
};