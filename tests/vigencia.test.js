import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accesoAnulado } from "../lib/vigencia.js";

const respuesta = (filas, ok = true) => async () => ({ ok, json: async () => filas });
const base = { url: "https://x.supabase.co", clave: "sb_secret_x" };

test("reembolso: compro=false anula el acceso de pago", async () => {
  assert.equal(await accesoAnulado("a@x.com", { ...base, fetchImpl: respuesta([{ compro: false }]), cache: new Map() }), true);
});

test("compra vigente, sin fila, claves y errores: no se corta el acceso", async () => {
  assert.equal(await accesoAnulado("a@x.com", { ...base, fetchImpl: respuesta([{ compro: true }]), cache: new Map() }), false);
  assert.equal(await accesoAnulado("a@x.com", { ...base, fetchImpl: respuesta([]), cache: new Map() }), false);
  assert.equal(await accesoAnulado("clave:FUNDADOR-1", { ...base, fetchImpl: respuesta([{ compro: false }]), cache: new Map() }), false);
  assert.equal(await accesoAnulado("a@x.com", { ...base, fetchImpl: respuesta([], false), cache: new Map() }), false);
  assert.equal(await accesoAnulado("a@x.com", { ...base, fetchImpl: async () => { throw new Error("caído"); }, cache: new Map() }), false);
  assert.equal(await accesoAnulado("a@x.com", { fetchImpl: respuesta([{ compro: false }]), cache: new Map() }), false);
});

test("se guarda 10 minutos: la segunda consulta no vuelve a la base", async () => {
  let llamadas = 0;
  const fetchImpl = async () => { llamadas++; return { ok: true, json: async () => [{ compro: false }] }; };
  const cache = new Map();
  await accesoAnulado("a@x.com", { ...base, fetchImpl, cache, ahora: 1000 });
  await accesoAnulado("a@x.com", { ...base, fetchImpl, cache, ahora: 1000 + 5 * 60000 });
  assert.equal(llamadas, 1);
  await accesoAnulado("a@x.com", { ...base, fetchImpl, cache, ahora: 1000 + 11 * 60000 });
  assert.equal(llamadas, 2);
});

test("precio: ninguna página pública ni el agente mencionan el lanzamiento vencido", () => {
  const cfg = JSON.parse(readFileSync("contenido/config.json", "utf8"));
  assert.equal(cfg.precio, "US$ 44,90");
  for (const f of ["index.html", "forja.html", "empezar.html", "inicio.html", "web/shell.js", "web/bienvenida.js", "web/guia-forja.js", "api/agente.js"]) {
    const t = readFileSync(f, "utf8");
    assert.ok(!/30 de noviembre|24,90|\$ 39\.000/.test(t), `${f} todavía habla del precio de lanzamiento`);
  }
});

test("servicios: la landing pública existe, con su dirección y sin sesión obligatoria", () => {
  const t = readFileSync("servicios.html", "utf8");
  assert.match(t, /rel="canonical" href="https:\/\/www\.forjaia\.com\/servicios"/);
  assert.ok(!/noindex/.test(t));
  assert.ok(t.includes("calendly.com/juampiacosta158/forja-ia-call"));
  const mw = readFileSync("middleware.js", "utf8");
  assert.ok(!/\/servicios/.test(mw), "middleware no debe proteger /servicios");
});
