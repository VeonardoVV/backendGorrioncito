import pandas as pd
import sys
from pathlib import Path

# 📌 Ruta del archivo
base_dir = Path(__file__).resolve().parent
archivo = base_dir / "RptProductos.xlsx"

if not archivo.exists():
    print(f"❌ No se encontró el archivo: {archivo}")
    sys.exit()

print(f"📂 Analizando archivo: {archivo}")

try:
    df = pd.read_excel(archivo, header=None, engine="openpyxl")
except Exception as e:
    print(f"❌ Error al leer el archivo: {e}")
    sys.exit()

# 🔍 Buscar encabezados
COLUMNAS = ["DESCRIPCION", "CATEGORIA", "MARCA"]
indices = {}
fila_encabezado = None

for i in range(df.shape[0]):
    fila = [str(df.iat[i, j]).strip().upper() for j in range(df.shape[1])]

    if all(col in fila for col in COLUMNAS):
        fila_encabezado = i
        for col in COLUMNAS:
            indices[col] = fila.index(col)
        break

if fila_encabezado is None:
    print("❌ No se encontraron las columnas necesarias")
    sys.exit()

print(f"✅ Encabezados encontrados en fila {fila_encabezado}")

# 📥 Extraer datos
datos = df.iloc[fila_encabezado + 1:]

# 🧹 Limpiar columnas
descripcion = datos.iloc[:, indices["DESCRIPCION"]].dropna().astype(str).str.strip()
categoria   = datos.iloc[:, indices["CATEGORIA"]].dropna().astype(str).str.strip()
marca       = datos.iloc[:, indices["MARCA"]].dropna().astype(str).str.strip()

# 📊 DataFrame combinado
df_limpio = pd.DataFrame({
    "descripcion": datos.iloc[:, indices["DESCRIPCION"]],
    "categoria": datos.iloc[:, indices["CATEGORIA"]],
    "marca": datos.iloc[:, indices["MARCA"]],
})

# 🧹 Limpiar
df_limpio = df_limpio.dropna()
df_limpio = df_limpio.astype(str).apply(lambda col: col.str.strip())

# 🔥 SOLO registros completos (los que quieres)
df_completos = df_limpio[
    (df_limpio["descripcion"] != "") &
    (df_limpio["categoria"] != "") &
    (df_limpio["marca"] != "")
]

# 🔁 Quitar duplicados por descripción
unicos = df_completos.drop_duplicates(subset=["descripcion"])

# 📊 Contar categorías y marcas únicas (SIN duplicados de producto)
categorias_unicas = unicos["categoria"].str.lower().nunique()
marcas_unicas = unicos["marca"].str.lower().nunique()

print("\n📊 RESUMEN FINAL:")
print(f"🧱 Total productos únicos: {len(unicos)}")
print(f"🏷️ Categorías únicas: {categorias_unicas}")
print(f"🏭 Marcas únicas: {marcas_unicas}")