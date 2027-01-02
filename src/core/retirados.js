// Ejercicios que Sergio quitó del catálogo base (enero de 2027). Se borran una sola vez del catálogo guardado;
// los que tienen historial, rutina, molestia o entreno en curso se quedan, y los que se creen después también.
import { canon } from "./nombres.js";

export const RETIRADOS = [
  "Press declinado con barra", "Press en suelo con mancuernas", "Pullover con mancuerna", "Fondos asistidos",
  "Elevaciones frontales con mancuernas", "Elevaciones frontales en polea", "Remo al mentón", "Dominadas asistidas",
  "Jalón con brazos rectos", "Remo Pendlay", "Remo invertido", "Encogimientos con barra",
  "Buenos días", "Sentadilla goblet", "Step-up", "Peso muerto sumo",
  "Peso muerto a una pierna", "Curl nórdico", "Curl concentrado", "Curl araña",
  "Curl en polea alta", "Patada de tríceps", "Fondos en banco", "Press francés con mancuernas",
  "Press JM", "Curl de muñeca inverso", "Paseo del granjero", "Crunch abdominal",
  "Elevación de piernas tumbado", "Elevación de rodillas colgado", "Giros rusos", "Leñador en polea",
  "Plancha lateral", "Pallof press",
];

/** Catálogo de `estado` sin los ejercicios retirados que no se usan en ningún sitio. */
export function catalogoSinRetirados(estado) {
  const fuera = new Set(RETIRADOS.map(canon));
  const usado = (e) => { if (e) { fuera.delete(e.ejercicioId); fuera.delete(canon(e.nombre)); } };
  for (const x of [...estado.sesiones, ...estado.rutinas, estado.borrador]) for (const e of (x && x.ejercicios) || []) usado(e);
  for (const m of estado.molestias) usado({ ejercicioId: m.ejercicioId });
  return estado.catalogo.filter((c) => !fuera.has(c.id));
}
