const fs = require("fs");
const path = require("path");
const xlsx = require("xlsx");

const { supabase } = require("../../config/supabase");
const { detectarYNormalizarEstructuraExcelProductos, detectarYNormalizarEstructuraCSVProductos } = require("../excel.service");

const FILE_PATH      = path.join(process.cwd(), "uploads", "productoKeyFacil.csv");
const FILE_PATH_XLSX = path.join(process.cwd(), "uploads", "productoKeyFacil.xlsx");

// ─────────────────────────────────────────────
// HELPER: Leer CSV respetando UTF-8 + BOM
// ─────────────────────────────────────────────
const leerCSV = (filePath) => {
  const contenido = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const workbook = xlsx.read(contenido, { type: "string" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return xlsx.utils.sheet_to_json(sheet);
};

// ─────────────────────────────────────────────
// HELPER: Escribir CSV respetando UTF-8 + BOM
// ─────────────────────────────────────────────
const escribirCSV = (filePath, datos) => {
  if (!datos || datos.length === 0) {
    fs.writeFileSync(filePath, "", "utf8");
    return;
  }

  const escapar = (val) => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    return str.includes(",") || str.includes('"') || str.includes("\n")
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  const headers = Object.keys(datos[0]);
  const filas = datos.map((row) => headers.map((h) => escapar(row[h])).join(","));
  const csv = [headers.join(","), ...filas].join("\n");

  fs.writeFileSync(filePath, "\ufeff" + csv, "utf8");
};

// ─────────────────────────────────────────────
// HELPER: Escribir XLSX
// ─────────────────────────────────────────────
const escribirXLSX = (filePath, datos) => {
  if (!datos || datos.length === 0) return;
  const worksheet = xlsx.utils.json_to_sheet(datos);
  const workbook  = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, worksheet, "Productos");
  xlsx.writeFile(workbook, filePath);
};

// ─────────────────────────────────────────────
// HELPER: Valor inválido
// ─────────────────────────────────────────────
const esInvalido = (value) =>
  value === null ||
  value === undefined ||
  value === "" ||
  String(value).toLowerCase() === "null";

// ─────────────────────────────────────────────
// HELPER: Normalizar string para comparación
// ─────────────────────────────────────────────
const normalizar = (str) =>
  String(str ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

// ─────────────────────────────────────────────
// HELPER: Detectar si el CSV tiene esquema BUCKET
// Columnas: prdcimgnombre, prdcimgnombrebucket, prdcprecio,
//           ctgraimgnombre, ctgraimgnombrebucket,
//           marcaimgnombre, marcaimgnombrebucket
// ─────────────────────────────────────────────
const esEsquemaBucket = (data) => {
  if (!data || !data.length) return false;
  const cols = Object.keys(data[0]).map((k) => k.toLowerCase());
  return (
    cols.includes("prdcimgnombre") &&
    cols.includes("ctgraimgnombre") &&
    cols.includes("marcaimgnombre")
  );
};

// ─────────────────────────────────────────────
// 1. LIMPIAR EXCEL → CSV
// ─────────────────────────────────────────────
async function limpiarExcelKeyFacil(rutaExcel) {
  try {
    console.log("📂 Leyendo archivo:", rutaExcel);

    const extension = path.extname(rutaExcel).toLowerCase();
    const esCSV = extension === ".csv";

    const { tipo, totalFilas, data } = esCSV
      ? await detectarYNormalizarEstructuraCSVProductos(rutaExcel)
      : await detectarYNormalizarEstructuraExcelProductos(rutaExcel);

    console.log(`📊 Tipo de esquema detectado: ${tipo} | Filas: ${totalFilas}`);

    if (!data.length) throw new Error("Archivo vacío o no se pudo leer");

    const resultado = data.filter((row) => {
      // Esquema BUCKET (prdcimgnombre, ctgraimgnombre, marcaimgnombre)
      if (esEsquemaBucket([row])) {
        return row.prdcimgnombre || row.ctgraimgnombre || row.marcaimgnombre;
      }
      // Esquema B clásico (DESCRIPCION, CATEGORIA, MARCA)
      if (tipo === "B") {
        return row.DESCRIPCION || row.CATEGORIA || row.MARCA || row.PRECIO;
      }
      // Esquema A clásico
      return row.PRDCIMGNOMBRE || row.CTGRAIMGNOMBRE || row.MARCAIMGNOMBRE;
    });

    console.log("✅ Filas limpias:", resultado.length);

    const dir = path.join("uploads");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    escribirCSV(FILE_PATH, resultado);
    console.log("📁 CSV generado en:", FILE_PATH);

    return { ok: true, tipo, totalFilas: resultado.length, archivo: FILE_PATH };

  } catch (error) {
    console.error("❌ Error limpiando archivo:", error.message);
    throw error;
  }
}

// ─────────────────────────────────────────────
// 2. FILTRAR FILAS INVÁLIDAS
// ─────────────────────────────────────────────
async function limpiarProductoKeyFacilCSV() {
  try {
    console.log("📂 Leyendo CSV:", FILE_PATH);
    if (!fs.existsSync(FILE_PATH)) throw new Error("No existe el archivo CSV");

    const data = leerCSV(FILE_PATH);
    console.log("📊 Filas originales:", data.length);

    const esBucket = esEsquemaBucket(data);
    console.log(`🔍 Esquema detectado: ${esBucket ? "BUCKET (prdcimgnombre...)" : "CLÁSICO (DESCRIPCION...)"}`);

    const filtrado = data.filter((row) => {
      if (esBucket) {
        // Validar con las columnas del esquema bucket (en minúsculas tal como vienen del CSV)
        return (
          !esInvalido(row.prdcimgnombre) &&
          !esInvalido(row.ctgraimgnombre) &&
          !esInvalido(row.marcaimgnombre)
        );
      }
      // Esquema clásico
      return (
        !esInvalido(row.DESCRIPCION) &&
        !esInvalido(row.CATEGORIA) &&
        !esInvalido(row.MARCA)
      );
    });

    console.log("🧹 Filas después de limpieza:", filtrado.length);

    escribirCSV(FILE_PATH, filtrado);
    console.log("✅ CSV actualizado correctamente");

    return { ok: true, antes: data.length, despues: filtrado.length, archivo: FILE_PATH };

  } catch (error) {
    console.error("❌ Error limpiando CSV:", error.message);
    throw error;
  }
}

// ─────────────────────────────────────────────
// 3. ELIMINAR DUPLICADOS POR DESCRIPCIÓN (vs DB + CSV interno)
// ─────────────────────────────────────────────
async function eliminarDuplicadosDescripcion() {
  try {
    console.log("📂 Leyendo CSV para eliminar duplicados:", FILE_PATH);
    if (!fs.existsSync(FILE_PATH)) throw new Error("No existe el archivo CSV");

    const data = leerCSV(FILE_PATH);
    console.log("📊 Filas originales:", data.length);

    const esBucket = esEsquemaBucket(data);
    console.log(`🔍 Esquema detectado: ${esBucket ? "BUCKET" : "CLÁSICO"}`);

    // ── PASO 1: Eliminar duplicados internos del CSV
    const vistos = new Set();
    const sinDuplicadosCSV = [];
    const eliminadosPorCSV = [];

    for (const row of data) {
      // Obtener descripción según esquema
      const descripcionRaw = esBucket ? row.prdcimgnombre : row.DESCRIPCION;
      const descripcionNorm = normalizar(descripcionRaw);
      if (!descripcionNorm) continue;

      if (vistos.has(descripcionNorm)) {
        eliminadosPorCSV.push(descripcionRaw);
        continue;
      }

      vistos.add(descripcionNorm);
      sinDuplicadosCSV.push(row);
    }

    console.log("🧹 Tras eliminar duplicados internos CSV:", sinDuplicadosCSV.length);
    console.log("🗑️  Eliminados por duplicado en CSV:", eliminadosPorCSV.length);

    // ── PASO 2: Traer TODOS los productos de DB
    const { data: productosDB, error } = await supabase
      .from("producto")
      .select("prdcimgnombre")
      .range(0, 99999);

    if (error) throw new Error("Error consultando productos en DB: " + error.message);

    const nombresEnDB = new Set(
      productosDB.map((p) => normalizar(p.prdcimgnombre))
    );
    console.log("🗃️ Productos en DB:", nombresEnDB.size);

    // ── PASO 3: Filtrar comparando contra DB en memoria
    const resultado = [];
    const eliminadosPorDB = [];

    for (const row of sinDuplicadosCSV) {
      const descripcionRaw  = esBucket ? row.prdcimgnombre : row.DESCRIPCION;
      const descripcionNorm = normalizar(descripcionRaw);

      if (nombresEnDB.has(descripcionNorm)) {
        eliminadosPorDB.push(descripcionRaw);
      } else {
        resultado.push(row);
      }
    }

    console.log("✅ Filas finales (no existen en DB):", resultado.length);
    console.log("🗑️  Eliminados por existir en DB:", eliminadosPorDB.length);

    escribirCSV(FILE_PATH, resultado);
    escribirXLSX(FILE_PATH_XLSX, resultado);
    console.log("📁 CSV y XLSX actualizados sin duplicados");

    return {
      ok: true,
      antes: data.length,
      despues: resultado.length,
      eliminadosPorCSV: eliminadosPorCSV.length,
      eliminadosPorDB: eliminadosPorDB.length,
      detalle: { eliminadosPorCSV, eliminadosPorDB },
    };

  } catch (error) {
    console.error("❌ Error eliminando duplicados:", error.message);
    throw error;
  }
}

// ─────────────────────────────────────────────
// 4. PREPARAR PARA INSERCIÓN (resolver IDs)
// ─────────────────────────────────────────────
async function prepararProductosParaInsercion() {
  try {
    console.log("📂 Leyendo CSV:", FILE_PATH);
    if (!fs.existsSync(FILE_PATH)) throw new Error("No existe el archivo productoKeyFacil.csv");

    const data = leerCSV(FILE_PATH);
    console.log("📊 Filas en CSV:", data.length);

    const esBucket = esEsquemaBucket(data);
    console.log(`🔍 Esquema detectado: ${esBucket ? "BUCKET" : "CLÁSICO"}`);

    // ── Productos existentes en DB
    const { data: productosDB, error: errProd } = await supabase
      .from("producto")
      .select("prdcimgnombre")
      .range(0, 99999);
    if (errProd) throw new Error("Error consultando productos: " + errProd.message);

    const nombresProductosDB = new Set(
      productosDB.map((p) => normalizar(p.prdcimgnombre))
    );
    console.log("🗃️ Productos ya en DB:", nombresProductosDB.size);

    // ── Categorías
    const { data: categoriasDB, error: errCat } = await supabase
      .from("categoria")
      .select("ctgraid, ctgraimgnombre");
    if (errCat) throw new Error("Error consultando categorías: " + errCat.message);

    const mapCategoria = new Map(
      categoriasDB.map((c) => [normalizar(c.ctgraimgnombre), c.ctgraid])
    );

    // ── Marcas
    const { data: marcasDB, error: errMarca } = await supabase
      .from("marca")
      .select("marcaid, marcaimgnombre");
    if (errMarca) throw new Error("Error consultando marcas: " + errMarca.message);

    const mapMarca = new Map(
      marcasDB.map((m) => [normalizar(m.marcaimgnombre), m.marcaid])
    );

    // ── Procesar filas
    const filasLimpias = [];
    const omitidos = [];
    const sinCategoria = [];
    const sinMarca = [];

    for (const row of data) {
      // ── Extraer campos según esquema
      const descripcion            = esBucket
        ? String(row.prdcimgnombre            || "").trim()
        : String(row.DESCRIPCION              || "").trim();

      const descripcionBucket      = esBucket
        ? String(row.prdcimgnombrebucket      || "").trim() || null
        : null;

      const categoriaNombre        = esBucket
        ? String(row.ctgraimgnombre           || "").trim()
        : String(row.CATEGORIA                || "").trim();

      const categoriaBucket        = esBucket
        ? String(row.ctgraimgnombrebucket     || "").trim() || null
        : null;

      const marcaNombre            = esBucket
        ? String(row.marcaimgnombre           || "").trim()
        : String(row.MARCA                    || "").trim();

      const marcaBucket            = esBucket
        ? String(row.marcaimgnombrebucket     || "").trim() || null
        : null;

      const precio = row.PRECIO ?? row.prdcprecio;

      if (!descripcion) continue;

      if (nombresProductosDB.has(normalizar(descripcion))) {
        omitidos.push(descripcion);
        continue;
      }

      const ctgraid = mapCategoria.get(normalizar(categoriaNombre));
      if (!ctgraid) sinCategoria.push({ descripcion, categoria: categoriaNombre });

      const marcaid = mapMarca.get(normalizar(marcaNombre));
      if (!marcaid) sinMarca.push({ descripcion, marca: marcaNombre });

      filasLimpias.push({
        DESCRIPCION:       descripcion,
        DESCRIPCIONBUCKET: descripcionBucket,
        CATEGORIA:         ctgraid  ?? categoriaNombre,
        CATEGORIABUCKET:   categoriaBucket,
        MARCA:             marcaid  ?? marcaNombre,
        MARCABUCKET:       marcaBucket,
        PRECIO:            precio !== undefined && precio !== "" ? Number(precio) : null,
      });
    }

    console.log("✅ Filas listas para inserción:", filasLimpias.length);
    console.log("⏭️  Omitidos (ya existen en DB):", omitidos.length);
    console.log("⚠️  Sin categoría en DB:", sinCategoria.length);
    console.log("⚠️  Sin marca en DB:", sinMarca.length);
    if (sinMarca.length)     console.log("🔍 Detalle sin marca:", sinMarca);
    if (sinCategoria.length) console.log("🔍 Detalle sin categoría:", sinCategoria);

    escribirCSV(FILE_PATH, filasLimpias);
    escribirXLSX(FILE_PATH_XLSX, filasLimpias);
    console.log("📁 CSV y XLSX preparados:", FILE_PATH);

    return {
      ok: true,
      totalOriginal: data.length,
      listos: filasLimpias.length,
      omitidosPorDuplicadoDB: omitidos.length,
      sinCategoria: sinCategoria.length,
      sinMarca: sinMarca.length,
      detalle: { omitidos, sinCategoria, sinMarca },
    };

  } catch (error) {
    console.error("❌ Error en prepararProductosParaInsercion:", error.message);
    throw error;
  }
}

// ─────────────────────────────────────────────
// 5. INSERTAR PRODUCTOS EN LA BASE DE DATOS
// ─────────────────────────────────────────────
async function insertarProductosEnDB() {
  try {
    console.log("📂 Leyendo CSV preparado:", FILE_PATH);
    if (!fs.existsSync(FILE_PATH)) throw new Error("No existe el archivo productoKeyFacil.csv");

    const data = leerCSV(FILE_PATH);
    console.log("📊 Filas a insertar:", data.length);

    if (!data.length) throw new Error("El CSV está vacío, ejecuta prepararProductosParaInsercion primero");

    const insertados = [];
    const errores    = [];

    // ── Cache para no crear categorías/marcas duplicadas en esta sesión
    const cacheCategoria = new Map(); // normNombre → ctgraid
    const cacheMarca     = new Map(); // normNombre → marcaid

    for (const row of data) {
      const descripcion       = String(row.DESCRIPCION       || "").trim();
      const descripcionBucket = String(row.DESCRIPCIONBUCKET || "").trim() || null;
      const precio            = row.PRECIO !== null && row.PRECIO !== "" ? Number(row.PRECIO) : null;

      try {
        // ─────────────────────────────────────
        // RESOLVER ctgraid
        // ─────────────────────────────────────
        let ctgraid = null;

        if (Number.isInteger(Number(row.CATEGORIA)) && !isNaN(Number(row.CATEGORIA))) {
          ctgraid = Number(row.CATEGORIA);
        } else {
          const categoriaNombre = String(row.CATEGORIA       || "").trim();
          const categoriaBucket = String(row.CATEGORIABUCKET || "").trim() || null;
          const categoriaNorm   = normalizar(categoriaNombre);

          if (cacheCategoria.has(categoriaNorm)) {
            ctgraid = cacheCategoria.get(categoriaNorm);
          } else {
            const { data: catExistente, error: errBuscar } = await supabase
              .from("categoria")
              .select("ctgraid")
              .ilike("ctgraimgnombre", categoriaNombre)
              .maybeSingle();

            if (errBuscar) throw new Error(`Error buscando categoría "${categoriaNombre}": ${errBuscar.message}`);

            if (catExistente) {
              ctgraid = catExistente.ctgraid;

              // ── Actualizar bucket si la DB no lo tiene y el CSV sí
              if (categoriaBucket) {
                const { data: catActual } = await supabase
                  .from("categoria")
                  .select("ctgraimgnombrebucket")
                  .eq("ctgraid", ctgraid)
                  .single();

                if (!catActual?.ctgraimgnombrebucket) {
                  await supabase
                    .from("categoria")
                    .update({ ctgraimgnombrebucket: categoriaBucket })
                    .eq("ctgraid", ctgraid);
                  console.log(`🖼️  Bucket actualizado en categoría ID ${ctgraid}: "${categoriaBucket}"`);
                }
              }

            } else {
              // Crear nueva categoría con bucket si existe
              const { data: catNueva, error: errCrear } = await supabase
                .from("categoria")
                .insert({
                  ctgraimgnombre:       categoriaNombre,
                  ctgraimgnombrebucket: categoriaBucket,   // null si no viene
                })
                .select("ctgraid")
                .single();

              if (errCrear) throw new Error(`Error creando categoría "${categoriaNombre}": ${errCrear.message}`);
              ctgraid = catNueva.ctgraid;
              console.log(`✨ Categoría creada: "${categoriaNombre}" (bucket: ${categoriaBucket ?? "—"}) → ID ${ctgraid}`);
            }

            cacheCategoria.set(categoriaNorm, ctgraid);
          }
        }

        // ─────────────────────────────────────
        // RESOLVER marcaid
        // ─────────────────────────────────────
        let marcaid = null;

        if (Number.isInteger(Number(row.MARCA)) && !isNaN(Number(row.MARCA))) {
          marcaid = Number(row.MARCA);
        } else {
          const marcaNombre = String(row.MARCA       || "").trim();
          const marcaBucket = String(row.MARCABUCKET || "").trim() || null;
          const marcaNorm   = normalizar(marcaNombre);

          if (cacheMarca.has(marcaNorm)) {
            marcaid = cacheMarca.get(marcaNorm);
          } else {
            const { data: marcaExistente, error: errBuscar } = await supabase
              .from("marca")
              .select("marcaid")
              .ilike("marcaimgnombre", marcaNombre)
              .maybeSingle();

            if (errBuscar) throw new Error(`Error buscando marca "${marcaNombre}": ${errBuscar.message}`);

            if (marcaExistente) {
              marcaid = marcaExistente.marcaid;

              // ── Actualizar bucket si la DB no lo tiene y el CSV sí
              if (marcaBucket) {
                const { data: marcaActual } = await supabase
                  .from("marca")
                  .select("marcaimgnombrebucket")
                  .eq("marcaid", marcaid)
                  .single();

                if (!marcaActual?.marcaimgnombrebucket) {
                  await supabase
                    .from("marca")
                    .update({ marcaimgnombrebucket: marcaBucket })
                    .eq("marcaid", marcaid);
                  console.log(`🖼️  Bucket actualizado en marca ID ${marcaid}: "${marcaBucket}"`);
                }
              }

            } else {
              // Crear nueva marca con bucket si existe
              const { data: marcaNueva, error: errCrear } = await supabase
                .from("marca")
                .insert({
                  marcaimgnombre:       marcaNombre,
                  marcaimgnombrebucket: marcaBucket,   // null si no viene
                })
                .select("marcaid")
                .single();

              if (errCrear) throw new Error(`Error creando marca "${marcaNombre}": ${errCrear.message}`);
              marcaid = marcaNueva.marcaid;
              console.log(`✨ Marca creada: "${marcaNombre}" (bucket: ${marcaBucket ?? "—"}) → ID ${marcaid}`);
            }

            cacheMarca.set(marcaNorm, marcaid);
          }
        }

        // ─────────────────────────────────────
        // INSERTAR PRODUCTO
        // ─────────────────────────────────────
        const { data: productoNuevo, error: errProducto } = await supabase
          .from("producto")
          .insert({
            prdcimgnombre:       descripcion,
            prdcimgnombrebucket: descripcionBucket,   // null si no viene
            prdcprecio:          precio,
            ctgraid:             ctgraid,
            marcaid:             marcaid,
          })
          .select("prdcid")
          .single();

        if (errProducto) throw new Error(`Error insertando producto "${descripcion}": ${errProducto.message}`);

        insertados.push({ prdcid: productoNuevo.prdcid, descripcion });
        console.log(`✅ Insertado: "${descripcion}" → ID ${productoNuevo.prdcid}`);

      } catch (errorFila) {
        console.error(`❌ Error en fila "${descripcion}":`, errorFila.message);
        errores.push({ descripcion, error: errorFila.message });
      }
    }

    console.log("─────────────────────────────────────────────");
    console.log("🎉 Inserción completada");
    console.log("✅ Insertados:", insertados.length);
    console.log("❌ Con errores:", errores.length);

    return {
      ok: true,
      totalLeidos: data.length,
      insertados:  insertados.length,
      errores:     errores.length,
      detalle: { insertados, errores },
    };

  } catch (error) {
    console.error("❌ Error general en insertarProductosEnDB:", error.message);
    throw error;
  }
}

module.exports = {
  limpiarExcelKeyFacil,
  limpiarProductoKeyFacilCSV,
  eliminarDuplicadosDescripcion,
  prepararProductosParaInsercion,
  insertarProductosEnDB,
};