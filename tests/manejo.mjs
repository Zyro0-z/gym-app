// La pantalla del entreno desde las pruebas e2e: campos, teclado propio, botón del panel, filas y menú.

/** @param {import("playwright").Page} p */
export function manejar(p) {
  const capa = p.locator(".modal-completo.entreno"), teclado = capa.locator(".teclado");
  const campo = (cual) => capa.getByRole("button", { name: new RegExp("^" + cual + ": ") });
  const yo = {
    capa, campo,
    /** Toca un campo («Peso» o «Repeticiones») y escribe el valor con el teclado de la app. */
    async escribir(cual, valor) {
      await campo(cual).click();
      for (const c of String(valor)) await teclado.getByRole("button", { name: c === "," ? "Coma" : c, exact: true }).click();
    },
    /** Lo que enseña un campo del panel. */
    valor: async (cual) => (await campo(cual).locator(".n").innerText()).trim(),
    /** Botón del panel o, con el teclado abierto, su tecla de aceptar. En Safari un interruptor transparente los tapa: se pulsa el envoltorio. */
    async pulsar() {
      const ok = teclado.locator(".tecla-ok");
      await ((await ok.isVisible()) ? ok : capa.locator(".panel-serie .accion")).click();
    },
    /** Apunta la serie que toca: peso (null para no tocarlo) y repeticiones, y la marca. */
    async serie(kg, reps) {
      if (kg !== null) await yo.escribir("Peso", kg);
      if (reps !== null) await yo.escribir("Repeticiones", reps);
      await yo.pulsar();
    },
    titulo: () => capa.locator(".en-nombre h1").innerText(),
    boton: async () => (await capa.locator(".panel-serie .accion button").innerText()).trim(),
    fila: (n) => capa.locator(".en-serie").nth(n - 1),
    /** Series del ejercicio a la vista, como se leen: «60 × 8». */
    filas: () => capa.locator(".en-serie .en-v").allInnerTexts(),
    /** Pasa a un ejercicio tocando su tramo de arriba. */
    irA: (nombre) => capa.locator(".en-tramos").getByRole("button", { name: new RegExp("^" + nombre + ",") }).click(),
    async menu(opcion) {
      await capa.getByRole("button", { name: /^Opciones de / }).click();
      await p.getByRole("menuitem", { name: opcion }).click();
    },
    terminar: () => capa.locator(".en-cab .terminar").click(),
  };
  return yo;
}
