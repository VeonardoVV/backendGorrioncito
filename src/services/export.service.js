// services/export.service.js
const { listarCategorias } = require("./categoria.service");
const { listarProductos } = require("./producto.service");
const { listarMarcas } = require("./marca.service");
const { convertirAExcelCSV } = require("../utils/convertToCsv");

const generarCSVBaseDeDatos = async () => {
  const [productos, categorias, marcas] = await Promise.all([
    listarProductos(),
    listarCategorias(),
    listarMarcas()
  ]);

  // =========================
  // 🧠 MAPAS
  // =========================
  const categoriasMap = new Map(
    categorias.map(c => [c.ctgraid, c])
  );

  const marcasMap = new Map(
    marcas.map(m => [m.marcaid, m])
  );

  // =========================
  // 🔗 JOIN
  // =========================
  const baseDeDatos = productos.map(p => {
    const categoria = categoriasMap.get(p.ctgraid) || {};
    const marca = marcasMap.get(p.marcaid) || {};

    return {
      prdcimgnombre: p.prdcimgnombre,
      prdcimgnombrebucket: p.prdcimgnombrebucket,
      prdcprecio: p.prdcprecio,

      ctgraimgnombre: categoria.ctgraimgnombre || "",
      ctgraimgnombrebucket: categoria.ctgraimgnombrebucket || "",

      marcaimgnombre: marca.marcaimgnombre || "",
      marcaimgnombrebucket: marca.marcaimgnombrebucket || ""
    };
  });

  // 👇 SOLO 1 CSV
  return convertirAExcelCSV(baseDeDatos);
};

module.exports = { generarCSVBaseDeDatos };