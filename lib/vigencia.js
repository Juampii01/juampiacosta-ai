// ¿Se anuló esta compra? Hotmart marca compro=false con un reembolso o un contracargo (api/hotmart.js), pero la cookie
// firmada dura 1 año. middleware.js usa esto para que quien fue reembolsado pase al plan gratis sin esperar a que venza.
// Solo devuelve true si hay una fila de ese email con compro === false. Sin fila, sin variables o ante cualquier error
// responde false: nunca se le corta el acceso a alguien que pagó por un fallo de la base.

const VIGENCIA_MS = 10 * 60 * 1000;
const memoria = new Map(); // email -> { anulado, hasta } (por instancia)

export async function accesoAnulado(email, { url, clave, fetchImpl = fetch, ahora = Date.now(), cache = memoria } = {}) {
  if (!url || !clave || typeof email !== "string" || !email.includes("@")) return false;
  const guardado = cache.get(email);
  if (guardado && guardado.hasta > ahora) return guardado.anulado;
  try {
    const h = { apikey: clave };
    if (clave.startsWith("eyJ")) h.Authorization = `Bearer ${clave}`;
    const r = await fetchImpl(`${url.replace(/\/$/, "")}/rest/v1/registros?email=eq.${encodeURIComponent(email)}&select=compro`, {
      headers: h, signal: AbortSignal.timeout(1500)
    });
    if (!r.ok) return false;
    const filas = await r.json();
    const anulado = Array.isArray(filas) && filas.length > 0 && filas[0].compro === false;
    if (cache.size > 2000) cache.clear();
    cache.set(email, { anulado, hasta: ahora + VIGENCIA_MS });
    return anulado;
  } catch {
    return false;
  }
}
