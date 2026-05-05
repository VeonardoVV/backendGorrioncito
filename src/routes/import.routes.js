const express = require("express");
const router = express.Router();

const multer = require("multer");
const upload = multer({ dest: "uploads/" });

const { 
  importDirectorio,
  importExcelKeyFacil
} = require("../controllers/import.controller");

// importar el respaldo de BaseDeDatosGorrioncito y reemplazar el que ya tenia 
router.post("/backupDirectorio", upload.single("archivo"), importDirectorio);

// importar con el excel de KeyFacil
router.post("/excelKeyFacil", upload.single("archivo"), importExcelKeyFacil);

module.exports = router;

