const convertirAExcelCSV = (datos) => {
  if (!datos || datos.length === 0) return "";

  const escapar = (value) => {
    if (value === null || value === undefined) return "";
    const str = String(value);
    // Escapar comillas internas duplicándolas, luego envolver en comillas
    return `"${str.replace(/"/g, '""')}"`;
  };

  // columnas (headers)
  const headers = Object.keys(datos[0]).join(",");

  // filas
  const rows = datos.map((item) =>
    Object.values(item).map(escapar).join(",")
  );

  return [headers, ...rows].join("\n");
};

module.exports = { convertirAExcelCSV };