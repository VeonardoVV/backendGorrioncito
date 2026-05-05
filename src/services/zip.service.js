const fs = require("fs");
const unzipper = require("unzipper");
const path = require("path");

/**
 * Descomprime un archivo ZIP en una carpeta destino
 * @param {string} rutaZip - ruta del archivo zip subido
 * @returns {string} ruta de la carpeta donde se descomprimió
 */
async function descomprimirZip(rutaZip) {
  try {
    const carpetaDestino = path.join(
      "uploads",
      "extract-" + Date.now()
    );

    // Crear carpeta destino
    fs.mkdirSync(carpetaDestino, { recursive: true });

    // Descomprimir
    await fs
      .createReadStream(rutaZip)
      .pipe(unzipper.Extract({ path: carpetaDestino }))
      .promise();

    return carpetaDestino;

  } catch (error) {
    console.error("Error al descomprimir ZIP:", error);
    throw new Error("No se pudo descomprimir el archivo ZIP");
  }
}

module.exports = {
  descomprimirZip,
};