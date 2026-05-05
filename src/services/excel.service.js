const xlsx = require("xlsx");

/**
 * Detecta estructura del Excel y normaliza columnas según plantilla válida
 */
async function detectarYNormalizarEstructuraExcelProductos(filePath) {
  const workbook = xlsx.readFile(filePath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  // matriz pura (sin headers)
  const data = xlsx.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
  });

  if (!data.length) throw new Error("Excel vacío");

  // ─────────────────────────────────────────────
  // ESQUEMAS PERMITIDOS
  // ─────────────────────────────────────────────
  const esquemaA = [
    "PRDCIMGNOMBRE",
    "PRDCIMGNOMBREBUCKET",
    "PRDCPRECIO",
    "CTGRAIMGNOMBRE",
    "CTGRAIMGNOMBREBUCKET",
    "MARCAIMGNOMBRE",
    "MARCAIMGNOMBREBUCKET",
  ];

  const esquemaB = [
    "DESCRIPCION",
    "CATEGORIA",
    "MARCA",
    "PRECIO",
  ];

  const normalizar = (v) => String(v || "").trim().toUpperCase();

  let headerIndex = -1;
  let tipo = null;

  // ─────────────────────────────────────────────
  // 1. BUSCAR FILA HEADER
  // ─────────────────────────────────────────────
  for (let i = 0; i < data.length; i++) {
    const fila = data[i].map(normalizar);

    const esA = esquemaA.every(col => fila.includes(col));
    const esB = esquemaB.every(col => fila.includes(col));

    if (esA) {
      headerIndex = i;
      tipo = "A";
      break;
    }

    if (esB) {
      headerIndex = i;
      tipo = "B";
      break;
    }
  }

  if (headerIndex === -1) {
    throw new Error("No se encontró un header válido");
  }

  // ─────────────────────────────────────────────
  // 2. RECORTAR DESDE HEADER
  // ─────────────────────────────────────────────
  const raw = data.slice(headerIndex);

  const headers = raw[0].map(normalizar);
  const rows = raw.slice(1);

  // ─────────────────────────────────────────────
  // 3. DEFINIR COLUMNAS PERMITIDAS
  // ─────────────────────────────────────────────
  const columnasPermitidas =
    tipo === "A" ? esquemaA : esquemaB;

  // índices válidos
  const indicesValidos = headers
    .map((h, idx) => (columnasPermitidas.includes(h) ? idx : -1))
    .filter(i => i !== -1);

  // ─────────────────────────────────────────────
  // 4. CONSTRUIR RESULTADO LIMPIO
  // ─────────────────────────────────────────────
  const resultado = rows.map(row => {
    const obj = {};

    indicesValidos.forEach(idx => {
      const key = headers[idx];
      obj[key] = row[idx];
    });

    return obj;
  });

  return {
    tipo,
    totalFilas: resultado.length,
    data: resultado,
  };
}

const fs = require("fs");

/**
 * Detecta estructura del CSV y normaliza columnas según plantilla válida
 */
async function detectarYNormalizarEstructuraCSVProductos(filePath) {
  const contenido = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");

  const lineas = contenido
    .split("\n")
    .map(l => l.trim())
    .filter(l => l.length > 0);

  if (!lineas.length) throw new Error("CSV vacío");

  // ─────────────────────────────────────────────
  // ESQUEMAS PERMITIDOS
  // ─────────────────────────────────────────────
  const esquemaA = [
    "PRDCIMGNOMBRE",
    "PRDCIMGNOMBREBUCKET",
    "PRDCPRECIO",
    "CTGRAIMGNOMBRE",
    "CTGRAIMGNOMBREBUCKET",
    "MARCAIMGNOMBRE",
    "MARCAIMGNOMBREBUCKET",
  ];

  const esquemaB = [
    "DESCRIPCION",
    "CATEGORIA",
    "MARCA",
    "PRECIO",
  ];

  const normalizar = (v) =>
    String(v || "")
      .trim()
      .toUpperCase();

  // ─────────────────────────────────────────────
  // 1. BUSCAR HEADER
  // ─────────────────────────────────────────────
  let headerIndex = -1;
  let tipo = null;
  let headers = [];

  for (let i = 0; i < lineas.length; i++) {
    const fila = lineas[i].split(",").map(normalizar);

    const esA = esquemaA.every(col => fila.includes(col));
    const esB = esquemaB.every(col => fila.includes(col));

    if (esA) {
      headerIndex = i;
      tipo = "A";
      headers = fila;
      break;
    }

    if (esB) {
      headerIndex = i;
      tipo = "B";
      headers = fila;
      break;
    }
  }

  if (headerIndex === -1) {
    throw new Error("No se encontró un header válido en el CSV");
  }

  // ─────────────────────────────────────────────
  // 2. RECORTAR DESDE HEADER
  // ─────────────────────────────────────────────
  const rows = lineas.slice(headerIndex + 1);

  // ─────────────────────────────────────────────
  // 3. COLUMNAS PERMITIDAS
  // ─────────────────────────────────────────────
  const columnasPermitidas =
    tipo === "A" ? esquemaA : esquemaB;

  const indicesValidos = headers
    .map((h, idx) => (columnasPermitidas.includes(h) ? idx : -1))
    .filter(i => i !== -1);

  // ─────────────────────────────────────────────
  // 4. CONSTRUIR RESULTADO LIMPIO
  // ─────────────────────────────────────────────
  const resultado = rows.map(row => {
    const valores = row.split(",").map(v => v.trim());
    const obj = {};

    indicesValidos.forEach(idx => {
      const key = headers[idx];
      obj[key] = valores[idx];
    });

    return obj;
  });

  return {
    tipo,
    totalFilas: resultado.length,
    data: resultado,
  };
}


module.exports = {  
  detectarYNormalizarEstructuraExcelProductos,
  detectarYNormalizarEstructuraCSVProductos
};