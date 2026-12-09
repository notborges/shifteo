<template>
  <DocPage
    title="MOV a MP4"
    lede="Convierte vídeos del iPhone y de cámaras en MP4 que se reproducen en todas partes, más ligeros, sin subirlos."
    :sections="sections"
    :action="{ to: '/video?to=mp4', label: 'Convertir MOV a MP4' }"
  >
    <p class="statement">Abre la página de vídeo de Shifteo, elige MP4, añade tu vídeo y expórtalo.</p>
    <OpenConverter to="/video?to=mp4">Convertir MOV a MP4</OpenConverter>

    <dl class="plate">
      <div><dt>Abre</dt><dd>MOV, MP4, WebM y MKV, también vídeos del iPhone</dd></div>
      <div><dt>Guarda en</dt><dd>MP4 (H.264), HEVC donde el dispositivo puede crearlo, o WebM</dd></div>
      <div><dt>Recorta</dt><dd>Quédate solo con la parte que quieras</dd></div>
      <div><dt>Subidas</dt><dd>Ninguna. Los vídeos se crean en este dispositivo</dd></div>
    </dl>

    <h2 id="steps">Cómo convertir MOV a MP4</h2>
    <ol>
      <li>Abre la página de vídeo de Shifteo y elige <b>MP4</b> en Formato. El botón de arriba lo hace por ti.</li>
      <li>Suelta el MOV en la página o pulsa <b>Elegir un vídeo</b>.</li>
      <li>Para quedarte solo con una parte, arrastra los tiradores de los extremos de la línea de tiempo, o pulsa <b>I</b> y <b>O</b> donde debe empezar y terminar.</li>
      <li>Pausa en cualquier punto y arrastra la línea sobre la imagen para comparar ese fotograma con el original.</li>
      <li>Pulsa <b>Exportar vídeo</b> y luego <b>Descargar</b>. En el móvil, <b>Guardar o compartir</b> lo deja en tus fotos.</li>
    </ol>

    <h2 id="example">Qué esperar</h2>
    <p>
      Exportamos el clip de 6 segundos de la playa, el de la página de vídeo, un MOV de 1920 × 1080 a 25 fotogramas
      por segundo, con la calidad predeterminada de 60, en Chrome en un Mac.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">Archivo</th><th scope="col" class="num">Tamaño</th></tr>
      </thead>
      <tbody>
        <tr><td>MOV, el original</td><td class="num">9,22 MB</td></tr>
        <tr><td>MP4 (H.264), mismo tamaño</td><td class="num good">3,79 MB</td></tr>
        <tr><td>MP4 (H.264), 720p</td><td class="num good">1,75 MB</td></tr>
        <tr><td>HEVC, mismo tamaño</td><td class="num good">2,69 MB</td></tr>
        <tr><td>WebM (VP9), mismo tamaño</td><td class="num good">2,62 MB</td></tr>
      </tbody>
    </table>
    <p>
      Cada uno tardó menos de un segundo. Un vídeo más largo tarda más o menos lo que dura, o menos: Shifteo usa los
      codificadores de vídeo del propio navegador, que funcionan en el chip gráfico en la mayoría de ordenadores y
      móviles. El tamaño depende de lo grabado. El movimiento rápido, el agua y las hojas necesitan más que una escena
      quieta.
    </p>

    <h2 id="formats">¿MP4, HEVC o WebM?</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Ideal para</th><th scope="col">Se reproduce en</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Enviar, compartir y editar</td><td>Todo</td></tr>
        <tr><td class="good">HEVC</td><td>Archivos más ligeros para guardar o enviar a dispositivos Apple</td><td>iPhone, Mac y la mayoría de dispositivos recientes</td></tr>
        <tr><td class="good">WebM</td><td>Vídeo en sitios web</td><td>Todos los navegadores actuales; algunas apps y iPhones antiguos no lo abren</td></tr>
      </tbody>
    </table>
    <p>
      HEVC solo aparece donde el navegador puede crearlo, lo que incluye la mayoría de Mac, iPhone y PC recientes.
    </p>

    <h2 id="original">Solo cambiar MOV a MP4</h2>
    <p>
      Un MOV del iPhone casi siempre lleva vídeo H.264 o HEVC, que un MP4 también admite. Elige <b>Original</b> en
      Calidad y Shifteo copia la imagen a un MP4 tal cual: no se recodifica nada, no se pierde nada y está listo al
      momento. El archivo queda más o menos del mismo tamaño.
    </p>

    <h2 id="smaller">Lo bastante ligero para enviarlo</h2>
    <p>
      Para una app de mensajería o un correo con límite de tamaño, elige <b>Tamaño del archivo</b> en Calidad y el
      tamaño que no debe superar. Shifteo calcula la tasa de bits según la duración y, si el archivo aún lo supera, lo
      crea otra vez, un poco más ligero. Recortar y bajar la resolución, por ejemplo a 720p, es lo que más ayuda.
    </p>

    <h2 id="hdr">Vídeos HDR del iPhone</h2>
    <p>
      El iPhone graba en HDR por defecto. Al recodificar sale un vídeo estándar, así que los cielos y las luces muy
      brillantes pueden verse más apagados que en el móvil, y Shifteo lo avisa al abrir un vídeo HDR. Para conservar
      el HDR, usa <b>Original</b>, que copia la imagen tal cual. Para que el iPhone deje de grabar en HDR, desactiva
      <b>Ajustes › Cámara › Grabar vídeo › Vídeo HDR</b>.
    </p>

    <h2 id="limits">Qué no se abre</h2>
    <p>
      Los navegadores no leen Apple ProRes, así que los vídeos ProRes de un iPhone Pro no se abren. Expórtalos antes
      como HEVC o H.264. HEVC y AV1 solo se abren donde el navegador puede reproducirlos en ese dispositivo, y Shifteo
      lo avisa cuando no puede. Para crear vídeo hace falta un navegador con WebCodecs: Chrome, Edge y Safari
      recientes, y Firefox en ordenador.
    </p>

    <h2 id="private">Tus vídeos se quedan en tu dispositivo</h2>
    <p>
      Shifteo crea el vídeo dentro de tu navegador. Nunca se sube, y el lugar, el dispositivo y la fecha que llevaba el
      original no se copian al archivo nuevo.
      <RouterLink :to="href('/privacy')">Cómo trata Shifteo tus archivos</RouterLink>, o
      <RouterLink :to="href('/heic-to-jpg')">convierte fotos HEIC a JPG</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
import OpenConverter from '@/components/OpenConverter.vue'

const sections = [
  { id: 'steps', title: 'Cómo convertir' },
  { id: 'example', title: 'Qué esperar' },
  { id: 'formats', title: '¿MP4, HEVC o WebM?' },
  { id: 'original', title: 'Solo cambiar MOV a MP4' },
  { id: 'smaller', title: 'Ligero para enviar' },
  { id: 'hdr', title: 'Vídeos HDR del iPhone' },
  { id: 'limits', title: 'Qué no se abre' },
  { id: 'private', title: 'Tus vídeos, en tu dispositivo' }
]
</script>
