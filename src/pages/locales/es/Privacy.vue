<template>
  <DocPage
    title="Privacidad"
    lede="Sin cuenta, sin subidas y sin rastreo. Así funciona en la práctica."
    :sections="sections"
  >
    <p class="statement">Tus imágenes y vídeos nunca salen de este dispositivo.</p>

    <dl class="plate">
      <div><dt>Subidas</dt><dd>Ninguna. Las imágenes y los vídeos se crean en esta pestaña del navegador.</dd></div>
      <div><dt>Cuenta</dt><dd>Ninguna. No tienes que registrarte.</dd></div>
      <div><dt>Rastreo</dt><dd>Ninguno. Sin análisis de tráfico, anuncios ni scripts de terceros.</dd></div>
      <div><dt>Almacenamiento</dt><dd>Solo en este navegador. Las imágenes, a las 24 horas; los vídeos, antes.</dd></div>
      <div><dt>Metadatos</dt><dd>Se eliminan de todos los archivos que guardas.</dd></div>
    </dl>

    <h2 id="device">Todo ocurre en tu dispositivo</h2>
    <p>
      Shifteo convierte las imágenes en esta pestaña del navegador, con códecs WebAssembly que se ejecutan en
      segundo plano mediante workers, y crea los vídeos con los codificadores de vídeo del propio navegador
      (WebCodecs), en el chip gráfico cuando lo hay. Tus imágenes y vídeos nunca se envían a un servidor, así que
      nadie más puede verlos, guardarlos ni usarlos para entrenar modelos. Una vez cargada, la página sigue funcionando sin
      conexión a internet.
    </p>

    <h2 id="offline">Funciona sin conexión</h2>
    <p>
      La primera vez que visitas cualquier página, tu navegador descarga Shifteo y todos sus conversores, unos
      20 MB, y guarda una copia. Después, Shifteo se abre y convierte en todos los formatos sin conexión a
      internet. Para comprobarlo, abre Shifteo una vez, activa el modo avión, recarga la página y convierte una
      imagen. Si tu navegador borra los datos del sitio, volverá a descargarlos en la siguiente visita.
    </p>

    <h2 id="storage">Qué se guarda y durante cuánto tiempo</h2>
    <p>
      Para que no pierdas tu trabajo al recargar la página, Shifteo guarda las imágenes que añades y tus ajustes
      en el almacenamiento del navegador (IndexedDB y almacenamiento local). Nada sale de tu dispositivo. Las
      imágenes guardadas se borran al cabo de 24 horas, al pulsar Borrar o al borrar los datos de este sitio en
      el navegador.
    </p>
    <p>
      Los vídeos son demasiado grandes para guardarlos entre recargas, así que solo se guardan tus ajustes de vídeo.
      Mientras se exporta un vídeo, el archivo nuevo se escribe en el almacenamiento privado del navegador, para que
      uno largo no tenga que caber en memoria. Se borra al cerrar el vídeo o abrir otro, y uno que quede de una
      pestaña cerrada se borra en una visita posterior.
    </p>

    <h2 id="metadata">Se eliminan los metadatos</h2>
    <p>
      Cada imagen se reconstruye a partir de sus píxeles, y cada vídeo se escribe en un archivo nuevo sin los
      metadatos del original. Los archivos que guardas quedan sin datos de ubicación, cámara, fecha ni otros datos
      ocultos de los originales.
    </p>

    <h2 id="tracking">Sin rastreo</h2>
    <p>
      No hay análisis de tráfico, anuncios ni scripts de terceros. Las fuentes se sirven desde este sitio.
      Shifteo no recopila nombres, direcciones de correo electrónico ni datos sobre tus archivos.
    </p>

    <h2 id="source">Compruébalo por tu cuenta</h2>
    <p>
      No tienes que confiar solo en nuestra palabra. Shifteo es de código abierto y
      <a :href="SOURCE_REPOSITORY_URL" target="_blank" rel="noopener">todo su código está en GitHub</a>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import DocPage from '@/components/DocPage.vue'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'

const sections = [
  { id: 'device', title: 'Todo ocurre en tu dispositivo' },
  { id: 'offline', title: 'Funciona sin conexión' },
  { id: 'storage', title: 'Qué se guarda y durante cuánto tiempo' },
  { id: 'metadata', title: 'Se eliminan los metadatos' },
  { id: 'tracking', title: 'Sin rastreo' },
  { id: 'source', title: 'Compruébalo por tu cuenta' }
]
</script>
