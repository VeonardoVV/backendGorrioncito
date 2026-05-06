const express = require("express");
const cors = require("cors");
const { supabase } = require("./config/supabase"); // ✅ tu cliente real

const productoRoutes = require("./routes/producto.routes");
const categoriaRoutes = require("./routes/categoria.routes");
const marcaRoutes = require("./routes/marca.routes");
const storageRoutes = require("./routes/storage.routes");
const importRoutes = require("./routes/import.routes");
const exportRoutes = require("./routes/export.routes");

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/crearProducto", productoRoutes);
app.use("/api/categorias", categoriaRoutes);
app.use("/api/marcas", marcaRoutes);
app.use("/api/storage", storageRoutes);
app.use("/api/import", importRoutes);
app.use("/api/export", exportRoutes);

// ─────────────────────────────────────────────────────────────
// VENTAS — rutas inline usando supabase client
// ─────────────────────────────────────────────────────────────

// GET /api/ventas
app.get("/api/ventas", async (req, res) => {
  const { data, error } = await supabase
    .from("ventas")
    .select("*")
    .order("fecha", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// POST /api/ventas
// Body: { nombre_completo, dni, items: [{ id_producto, cantidad }] }
app.post("/api/ventas", async (req, res) => {
  const { nombre_completo, dni, items } = req.body;

  if (!nombre_completo || !dni || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Datos incompletos." });
  }

  // PASO 1: Verificar stock
  const ids = items.map((i) => i.id_producto);
  const { data: stockData, error: stockError } = await supabase
    .from("producto")
    .select("prdcid, prdcstock")
    .in("prdcid", ids);

  if (stockError || !stockData) {
    return res.status(500).json({ error: "No se pudo verificar el stock." });
  }

  const sinStock = [];
  for (const item of items) {
    const row = stockData.find((r) => r.prdcid === item.id_producto);
    const stockActual = row?.prdcstock ?? 0;
    if (stockActual < item.cantidad) {
      sinStock.push(
        `id ${item.id_producto} (solicitado: ${item.cantidad}, disponible: ${stockActual})`
      );
    }
  }

  if (sinStock.length > 0) {
    return res.status(409).json({
      error: `Stock insuficiente para: ${sinStock.join(", ")}`,
    });
  }

  // PASO 2: Insertar venta
  const { data: ventaData, error: ventaError } = await supabase
    .from("ventas")
    .insert({ nombre_completo: nombre_completo.trim(), dni: dni.trim() })
    .select("id_venta")
    .single();

  if (ventaError || !ventaData) {
    return res.status(500).json({ error: ventaError?.message ?? "Error al crear la venta." });
  }

  const id_venta = ventaData.id_venta;

  // PASO 3: Insertar detalle_venta
  const detalles = items.map((item) => ({
    cantidad: item.cantidad,
    id_producto: item.id_producto,
    id_venta,
  }));

  const { error: detalleError } = await supabase
    .from("detalle_venta")
    .insert(detalles);

  if (detalleError) {
    return res.status(500).json({ error: detalleError.message });
  }

  // PASO 4: Descontar stock de cada producto
  for (const item of items) {
    const stockActual = stockData.find((r) => r.prdcid === item.id_producto)?.prdcstock ?? 0;
    const nuevoStock = Math.max(0, stockActual - item.cantidad);

    const { error: updateError } = await supabase
      .from("producto")
      .update({ prdcstock: nuevoStock })
      .eq("prdcid", item.id_producto);

    if (updateError) {
      console.error(`Error al actualizar stock del producto ${item.id_producto}:`, updateError.message);
      // No cortamos — la venta ya quedó registrada
    }
  }

  res.status(201).json({ id_venta });
});

// PUT /api/ventas/:id
app.put("/api/ventas/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre_completo, dni } = req.body;

  const { data, error } = await supabase
    .from("ventas")
    .update({ nombre_completo, dni })
    .eq("id_venta", id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "Venta no encontrada." });
  res.json(data);
});

// DELETE /api/ventas/:id
app.delete("/api/ventas/:id", async (req, res) => {
  const { id } = req.params;

  const { data, error } = await supabase
    .from("ventas")
    .delete()
    .eq("id_venta", id)
    .select("id_venta")
    .single();

  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "Venta no encontrada." });
  res.json({ deleted: data.id_venta });
});

module.exports = app;