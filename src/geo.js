'use strict';
// Cálculos de distância para a busca por proximidade.

const RAIO_TERRA_KM = 6371;
const rad = (g) => (g * Math.PI) / 180;

/** Distância em km entre dois pontos (fórmula de Haversine). */
function distanciaKm(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.sqrt(a));
}

/** Retângulo que contém o círculo de raio `km` — usado para pré-filtrar no SQL com índice. */
function caixaDelimitadora(lat, lon, km) {
  const dLat = km / 111.32;
  const dLon = km / (111.32 * Math.max(Math.cos(rad(lat)), 0.01));
  return { latMin: lat - dLat, latMax: lat + dLat, lonMin: lon - dLon, lonMax: lon + dLon };
}

module.exports = { distanciaKm, caixaDelimitadora };
