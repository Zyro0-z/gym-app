// Ejercicios con imagen en assets/ejercicios/ (<id>.webp y <id>-mini.webp). Las hace tools/ejercicios/preparar.py.
const CON_IMAGEN = new Set([
  "aducciondecaderaenmaquina",
  "curlconmancuernas",
  "curlenpoleabaja",
  "curlfemoralsentado",
  "curlmartillo",
  "curlmartilloconcuerda",
  "elevacioneslateralesconmancuernas",
  "extensiondecuadriceps",
  "extensiondetricepsaunbrazoenpolea",
  "extensiondetricepssobrelacabeza",
  "extensionsobrelacabezaconmancuerna",
  "gemelosenprensa",
  "jalonalpecho",
  "pajarosenmaquina",
  "pajarosenpolea",
  "pecdeck",
  "pressinclinadoconmancuernas",
  "pressinclinadoenmaquina",
  "pressmilitarenmaquina",
  "pulloverpolea",
  "remoenpoleabaja",
  "remoent",
  "remopechoapoyado",
  "sentadillahack",
]);
export const tieneImagen = (id) => CON_IMAGEN.has(id);
export const conImagen = () => [...CON_IMAGEN];
