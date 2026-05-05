const { procesarArchivosExcel, procesarExcelKeyfacil } = require("./product-from-directory.service");
const { limpiarExcelKeyFacil,limpiarProductoKeyFacilCSV, eliminarDuplicadosDescripcion, prepararProductosParaInsercion,insertarProductosEnDB } = require("./product-from-excel.service");

module.exports = {
  limpiarExcelKeyFacil,limpiarProductoKeyFacilCSV, eliminarDuplicadosDescripcion, prepararProductosParaInsercion,insertarProductosEnDB
};