<template>
  <DocPage
    title="PNG a WebP"
    lede="Reduce tus PNG a un tercio de su tamaño para la web y conserva cada píxel y la transparencia."
    :sections="sections"
    :action="{ to: '/?to=webp&mode=lossless', label: 'Convertir PNG a WebP' }"
  >
    <p class="statement">Elige WebP y Sin pérdida, añade tus archivos PNG y guarda.</p>
    <OpenConverter to="/?to=webp&mode=lossless">Convertir PNG a WebP</OpenConverter>

    <dl class="plate">
      <div><dt>Sin pérdida</dt><dd>Cada píxel queda igual que en el PNG</dd></div>
      <div><dt>Transparencia</dt><dd>Se conserva, con o sin pérdida</dd></div>
      <div><dt>Se abre en</dt><dd>Todos los navegadores actuales y la mayoría de las apps de imagen</dd></div>
      <div><dt>Subidas</dt><dd>Ninguna. Los archivos se convierten en este dispositivo</dd></div>
    </dl>

    <h2 id="steps">Cómo convertir PNG a WebP</h2>
    <ol>
      <li>Abre Shifteo, elige <b>WebP</b> en Formato y <b>Sin pérdida</b> en Calidad. El botón de arriba hace las dos cosas.</li>
      <li>Suelta tus archivos PNG en la página o pulsa <b>Elegir imágenes</b>. Puedes añadir todos los que quieras.</li>
      <li>Comprueba el nuevo tamaño debajo de cada imagen y compárala con el original.</li>
      <li>Pulsa <b>Descargar</b> para guardar un archivo, o <b>Descargar todo</b> para obtener todos los archivos en un solo ZIP.</li>
    </ol>

    <h2 id="example">Qué medimos</h2>
    <table class="figures">
      <thead>
        <tr>
          <th scope="col">Imagen</th>
          <th scope="col" class="num">PNG</th>
          <th scope="col" class="num">WebP sin pérdida</th>
          <th scope="col" class="num">WebP con calidad 80</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Captura de pantalla <span class="note">2880 × 1800</span></td><td class="num">337 KB</td><td class="num good">107 KB</td><td class="num">123 KB</td></tr>
        <tr><td>Icono transparente <span class="note">512 × 512</span></td><td class="num">10,5 KB</td><td class="num good">3,6 KB</td><td class="num">3,8 KB</td></tr>
      </tbody>
    </table>
    <p>
      Al abrirlos, los dos archivos sin pérdida muestran exactamente los mismos píxeles y la misma transparencia
      que los PNG, con un tercio del tamaño. En capturas de pantalla, iconos y otros gráficos planos, el WebP
      sin pérdida suele ocupar tan poco como la versión con pérdida. Así puedes conservar la calidad. Para fotos
      guardadas en PNG, prueba con calidad 80. El archivo suele ser mucho más pequeño y a la mayoría le parece
      igual.
    </p>

    <h2 id="transparency">¿Se conserva la transparencia?</h2>
    <p>
      Sí. WebP admite transparencia y Shifteo la conserva tanto en archivos con pérdida como sin pérdida. En el
      icono de arriba, cada píxel transparente o semitransparente quedó exactamente igual con los dos ajustes.
    </p>

    <h2 id="keep-png">Cuándo conservar el PNG</h2>
    <p>
      Conserva el PNG si vas a usar el archivo donde no se admite WebP. Es el caso de algunos programas
      antiguos, formularios que solo aceptan PNG o JPEG e iconos de apps o sitios en plataformas que piden PNG.
      Para una página web, WebP es la mejor opción.
    </p>

    <h2 id="private">Tus archivos se quedan en tu dispositivo</h2>
    <p>
      Shifteo convierte los archivos en tu navegador. Nunca se suben.
      <RouterLink :to="href('/privacy')">Cómo trata Shifteo tus archivos</RouterLink>, o
      <RouterLink :to="href('/heic-to-jpg')">convierte HEIC a JPG</RouterLink>.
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
  { id: 'example', title: 'Qué medimos' },
  { id: 'transparency', title: '¿Se conserva la transparencia?' },
  { id: 'keep-png', title: 'Cuándo conservar el PNG' },
  { id: 'private', title: 'Tus archivos se quedan en tu dispositivo' }
]
</script>
