// Ajustes › Entrenamiento: pasos de peso, pantalla y discos.
import { poner } from "../../ui/dom.js";
import { pedirTexto, seccion, lista, celda, interruptor, stepper } from "../../ui/controles.js";
import { kgTxt } from "./comun.js";
import { leerNumero } from "../../core/formato.js";
import { gimnasioActivo } from "../../core/gimnasios.js";

/* ---------- Entrenamiento ---------- */

export function vistaEntrenamiento(_p, app) {
  const { store } = app;
  const g = (f) => store.guardarAjustes((a) => f(a.entreno), { analitico: false });
  return {
    titulo: "Entrenamiento",
    render(c) {
      const e = store.estado.ajustes.entreno;
      const { barra, discos } = gimnasioActivo(store.estado.ajustes);
      poner(c,
        seccion({ cab: "Al apuntar" }, lista([
          celda({ titulo: "Paso del peso", control: stepper({ valor: e.pasoPeso, min: 0.25, max: 10, paso: 0.25, formato: kgTxt, etiqueta: "paso del peso", alCambiar: (v) => g((x) => { x.pasoPeso = v; }) }) }),
        ])),
        seccion({ cab: "Pantalla" }, lista([
          celda({ titulo: "Mantener la pantalla encendida", control: interruptor(e.pantallaEncendida !== false, (v) => g((x) => { x.pantallaEncendida = v; }), "Pantalla encendida") }),
        ])),
        seccion({ cab: "Calculadora de discos" }, lista([
          celda({ titulo: "Barra", control: stepper({ valor: barra, min: 0, max: 40, paso: 0.5, formato: kgTxt, etiqueta: "peso de la barra", alCambiar: (v) => g((x) => { x.barra = v; }) }) }),
          celda({ titulo: "Discos", valor: discos.map((d) => String(d).replace(".", ",")).join(" · ") || "Ninguno", chevron: true, alPulsar: async () => {
            const t = await pedirTexto(app, { titulo: "Discos (kg)", valor: discos.map((d) => String(d).replace(".", ",")).join("; "), placeholder: "25; 20; 15; 10; 5; 2,5; 1,25" });
            if (t == null) return;
            const l = [...new Set(t.split(/[;\s]+/).map(leerNumero).filter((v) => Number.isFinite(v) && v > 0 && v <= 50))].sort((a, b) => b - a);
            if (!l.length) { await app.alerta({ titulo: "Sin discos", mensaje: "Escribe los tamaños separados por punto y coma, por ejemplo 20; 10; 2,5." }); return; }
            g((x) => { x.discos = l; });
          } }),
        ])));
    },
  };
}
vistaEntrenamiento.pestana = "hoy";
