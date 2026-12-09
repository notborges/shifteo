<template>
  <DocPage
    title="Guias"
    lede="Em qual formato de imagem e de vídeo salvar e como fazer conversões comuns. Tudo testado no Shifteo."
    :sections="sections"
  >
    <p class="statement">Para um site, salve em WebP. Para enviar uma foto a qualquer lugar, salve em JPEG. Para vídeo, MP4.</p>

    <h2 id="formats">Qual formato de imagem usar</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Ideal para</th><th scope="col">Abre em</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">WebP</td><td>Fotos e imagens gráficas em sites</td><td>Todos os navegadores atuais e a maioria dos apps</td></tr>
        <tr><td class="good">AVIF</td><td>Fotos com o menor tamanho. Demora mais para converter</td><td>Navegadores atuais e menos apps</td></tr>
        <tr><td class="good">JPEG</td><td>Fotos para enviar, compartilhar ou imprimir</td><td>Qualquer lugar</td></tr>
        <tr><td class="good">PNG</td><td>Capturas de tela, ícones e imagens que precisam manter cada pixel</td><td>Qualquer lugar</td></tr>
        <tr><td class="good">JPEG XL</td><td>Arquivos pequenos que preservam cada pixel</td><td>Ainda em poucos apps</td></tr>
      </tbody>
    </table>
    <p>
      Todos os formatos mantêm a transparência, exceto JPEG. WebP, AVIF e JPEG XL também podem salvar sem perdas, mantendo cada pixel.
    </p>


    <h2 id="video">Qual formato de vídeo usar</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Ideal para</th><th scope="col">Abre em</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Enviar, compartilhar e editar</td><td>Qualquer lugar</td></tr>
        <tr><td class="good">HEVC</td><td>Arquivos menores para guardar ou mandar para aparelhos Apple</td><td>iPhones, Macs e a maioria dos aparelhos recentes</td></tr>
        <tr><td class="good">WebM</td><td>Vídeo em sites</td><td>Todos os navegadores atuais</td></tr>
        <tr><td class="good">GIF</td><td>Animações curtas para chats, documentos e issues</td><td>Tudo, sem som</td></tr>
        <tr><td class="good">WebP</td><td>Animações curtas em sites, bem menores que um GIF</td><td>Todos os navegadores atuais, sem som</td></tr>
        <tr><td class="good">M4A</td><td>Guardar só o som</td><td>Tudo</td></tr>
      </tbody>
    </table>
    <p>
      MP4 aqui é vídeo H.264 num arquivo MP4. O HEVC também sai como MP4, cerca de um terço menor, e o Shifteo o
      oferece onde o aparelho consegue gerá-lo. GIFs e WebPs repetem sem parar e não têm som; o M4A guarda só o som.
    </p>
    <h2 id="guides">Guias</h2>
    <ul class="guides">
      <li>
        <RouterLink :to="href('/heic-to-jpg')">HEIC para JPG</RouterLink>
        <span>Transforme fotos do iPhone em JPGs que abrem em qualquer lugar.</span>
      </li>
      <li>
        <RouterLink :to="href('/png-to-webp')">PNG para WebP</RouterLink>
        <span>Um terço do tamanho, com todos os pixels e a transparência preservados.</span>
      </li>
      <li>
        <RouterLink :to="href('/mov-to-mp4')">MOV para MP4</RouterLink>
        <span>Vídeos do iPhone e de câmeras menores, num formato que abre em qualquer lugar.</span>
      </li>
      <li>
        <RouterLink :to="href('/privacy')">Privacidade</RouterLink>
        <span>Por que suas imagens e vídeos nunca saem do seu dispositivo.</span>
      </li>
    </ul>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'

const sections = [
  { id: 'formats', title: 'Formatos de imagem' },
  { id: 'video', title: 'Formatos de vídeo' },
  { id: 'guides', title: 'Guias' }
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
