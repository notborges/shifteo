<template>
  <DocPage
    title="Guías"
    lede="En qué formato de imagen y de vídeo guardar y cómo hacer conversiones habituales. Todo probado en Shifteo."
    :sections="sections"
  >
    <p class="statement">Para un sitio web, guarda en WebP. Para enviar una foto a cualquier lugar, guarda en JPEG. Para vídeo, MP4.</p>

    <h2 id="formats">Qué formato de imagen usar</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Ideal para</th><th scope="col">Se abre en</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">WebP</td><td>Fotos y gráficos en sitios web</td><td>Todos los navegadores actuales y la mayoría de las apps</td></tr>
        <tr><td class="good">AVIF</td><td>Las fotos más pequeñas. Tarda más en convertir</td><td>Navegadores actuales y menos apps</td></tr>
        <tr><td class="good">JPEG</td><td>Fotos para enviar, compartir o imprimir</td><td>Cualquier lugar</td></tr>
        <tr><td class="good">PNG</td><td>Capturas de pantalla, iconos e imágenes que deben conservar cada píxel</td><td>Cualquier lugar</td></tr>
        <tr><td class="good">JPEG XL</td><td>Archivos pequeños que conservan cada píxel</td><td>Aún en pocas apps</td></tr>
      </tbody>
    </table>
    <p>
      Todos los formatos conservan la transparencia salvo JPEG. WebP, AVIF y JPEG XL también se pueden guardar sin pérdida y conservar cada píxel.
    </p>


    <h2 id="video">Qué formato de vídeo usar</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Ideal para</th><th scope="col">Se reproduce en</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Enviar, compartir y editar</td><td>Cualquier lugar</td></tr>
        <tr><td class="good">HEVC</td><td>Archivos más ligeros para guardar o enviar a dispositivos Apple</td><td>iPhone, Mac y la mayoría de dispositivos recientes</td></tr>
        <tr><td class="good">WebM</td><td>Vídeo en sitios web</td><td>Todos los navegadores actuales</td></tr>
        <tr><td class="good">GIF</td><td>Animaciones cortas para chats, documentos e incidencias</td><td>Todo, sin sonido</td></tr>
        <tr><td class="good">WebP</td><td>Animaciones cortas en sitios web, mucho más ligeras que un GIF</td><td>Todos los navegadores actuales, sin sonido</td></tr>
        <tr><td class="good">M4A</td><td>Quedarse solo con el sonido</td><td>Todo</td></tr>
      </tbody>
    </table>
    <p>
      Aquí MP4 significa vídeo H.264 en un archivo MP4. HEVC también se guarda como MP4, un tercio más ligero, y
      Shifteo lo ofrece donde el dispositivo puede crearlo. Los GIF y WebP se repiten sin fin y no tienen sonido; el M4A guarda solo el sonido.
    </p>
    <h2 id="guides">Guías</h2>
    <ul class="guides">
      <li>
        <RouterLink :to="href('/heic-to-jpg')">HEIC a JPG</RouterLink>
        <span>Convierte fotos del iPhone a JPG para abrirlas en cualquier lugar.</span>
      </li>
      <li>
        <RouterLink :to="href('/png-to-webp')">PNG a WebP</RouterLink>
        <span>Un tercio del tamaño, con cada píxel y la transparencia intactos.</span>
      </li>
      <li>
        <RouterLink :to="href('/mov-to-mp4')">MOV a MP4</RouterLink>
        <span>Vídeos del iPhone y de cámaras más ligeros, en un formato que se reproduce en todas partes.</span>
      </li>
      <li>
        <RouterLink :to="href('/privacy')">Privacidad</RouterLink>
        <span>Por qué tus imágenes y vídeos nunca salen de tu dispositivo.</span>
      </li>
    </ul>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'

const sections = [
  { id: 'formats', title: 'Formatos de imagen' },
  { id: 'video', title: 'Formatos de vídeo' },
  { id: 'guides', title: 'Guías' }
]
</script>

<style scoped>
.guides {
  display: grid;
  margin-top: 14px;
  list-style: none;
}

.guides li {
  display: grid;
  grid-template-columns: 160px 1fr;
  gap: 16px;
  padding: 13px 0;
  font-size: 15px;
  line-height: 1.45;
  border-top: 1px solid rgb(255 255 255 / 0.09);
}

.guides li:last-child {
  border-bottom: 1px solid rgb(255 255 255 / 0.09);
}

.guides a {
  font-weight: 600;
  color: var(--screen-ink);
  text-decoration: none;
}

.guides a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.guides span {
  color: rgb(236 236 231 / 0.72);
}

@media (max-width: 600px) {
  .guides li {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
