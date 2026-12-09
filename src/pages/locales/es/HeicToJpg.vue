<template>
  <DocPage
    title="HEIC a JPG"
    lede="Convierte fotos del iPhone a JPG para abrirlas en cualquier lugar, sin subirlas."
    :sections="sections"
    :action="{ to: '/?to=jpeg', label: 'Convertir HEIC a JPG' }"
  >
    <p class="statement">Abre Shifteo, elige JPEG, añade tus fotos HEIC y guarda.</p>
    <OpenConverter to="/?to=jpeg">Convertir HEIC a JPG</OpenConverter>

    <dl class="plate">
      <div><dt>Abre</dt><dd>Fotos HEIC y HEIF de iPhone, iPad y otras cámaras</dd></div>
      <div><dt>Guarda en</dt><dd>JPEG o WebP, AVIF, PNG y otros formatos</dd></div>
      <div><dt>Lotes</dt><dd>Una foto a la vez o todas en un ZIP</dd></div>
      <div><dt>Subidas</dt><dd>Ninguna. Las fotos se convierten en este dispositivo</dd></div>
    </dl>

    <h2 id="steps">Cómo convertir HEIC a JPG</h2>
    <ol>
      <li>Abre Shifteo y elige <b>JPEG</b> en Formato. El botón de arriba lo hace por ti.</li>
      <li>Suelta tus fotos HEIC en la página o pulsa <b>Elegir imágenes</b>. Puedes añadir todas las que quieras.</li>
      <li>Arrastra la línea sobre la imagen para comparar el JPEG con el original. Con calidad 80, a la mayoría le parece igual que el original.</li>
      <li>Pulsa <b>Descargar</b> para guardar una foto, o <b>Descargar todo</b> para obtener todas las fotos en un solo ZIP.</li>
    </ol>

    <h2 id="example">Qué puedes esperar</h2>
    <p>
      Convertimos un HEIC de 3840 × 2556 del puerto de Symi (la foto de la página de inicio) con los ajustes predeterminados.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">Archivo</th><th scope="col" class="num">Tamaño</th></tr>
      </thead>
      <tbody>
        <tr><td>HEIC, el original</td><td class="num">2,73 MB</td></tr>
        <tr><td>JPEG, calidad 80</td><td class="num good">2,08 MB</td></tr>
      </tbody>
    </table>
    <p>
      El tamaño varía según la foto. HEIC comprime más que JPEG, así que un JPEG de alta calidad puede ocupar
      más que el HEIC original. Si necesitas un archivo más pequeño, baja la calidad o reduce las dimensiones en
      Tamaño. También puedes guardar en WebP, que se abre en cualquier navegador actual.
    </p>

    <h2 id="metadata">¿Se conserva la ubicación?</h2>
    <p>
      No. Shifteo reconstruye cada foto a partir de sus píxeles. El JPEG queda sin datos de ubicación, cámara,
      fecha ni otros datos ocultos del HEIC. Eso viene bien al compartir. Si necesitas conservar la fecha en que
      se tomó la foto, expórtala desde tu dispositivo o desde la app Fotos.
    </p>

    <h2 id="live-photos">Live Photos y otros archivos con varias imágenes</h2>
    <p>
      Un archivo HEIC puede contener más de una imagen. Shifteo convierte la primera, que en el iPhone es la
      foto en sí. La parte animada de una Live Photo está en un archivo MOV aparte, que la
      <RouterLink :to="href('/video')">página de vídeo</RouterLink> convierte en MP4.
    </p>

    <h2 id="iphone">Cómo hacer que tu iPhone deje de guardar en HEIC</h2>
    <p>
      Para guardar en JPG desde el principio, abre <b>Ajustes › Cámara › Formatos</b> y elige <b>El Más Compatible</b>.
      Así las fotos ocupan más espacio en el iPhone. Para conservar HEIC en el iPhone y recibir JPG en tu Mac o PC, ve a
      <b>Ajustes › Apps › Fotos › Transferir a Mac o PC</b> y selecciona <b>Automático</b>.
    </p>

    <h2 id="private">Tus fotos se quedan en tu dispositivo</h2>
    <p>
      Shifteo convierte las fotos en tu navegador. Nunca se suben, así que nadie más puede verlas ni guardarlas.
      <RouterLink :to="href('/privacy')">Cómo trata Shifteo tus archivos</RouterLink>, o
      <RouterLink :to="href('/png-to-webp')">convierte PNG a WebP</RouterLink>.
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
  { id: 'example', title: 'Qué puedes esperar' },
  { id: 'metadata', title: '¿Se conserva la ubicación?' },
  { id: 'live-photos', title: 'Live Photos' },
  { id: 'iphone', title: 'Cómo hacer que tu iPhone deje de guardar en HEIC' },
  { id: 'private', title: 'Tus fotos se quedan en tu dispositivo' }
]
</script>
