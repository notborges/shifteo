<template>
  <DocPage
    title="HEIC para JPG"
    lede="Transforme fotos do iPhone em JPGs que abrem em qualquer lugar, sem enviar as fotos."
    :sections="sections"
    :action="{ to: '/?to=jpeg', label: 'Converter HEIC para JPG' }"
  >
    <p class="statement">Abra o Shifteo, escolha JPEG, adicione suas fotos HEIC e salve.</p>
    <OpenConverter to="/?to=jpeg">Converter HEIC para JPG</OpenConverter>

    <dl class="plate">
      <div><dt>Abre</dt><dd>Fotos HEIC e HEIF de iPhone, iPad e outras câmeras</dd></div>
      <div><dt>Salva em</dt><dd>JPEG ou WebP, AVIF, PNG e outros</dd></div>
      <div><dt>Lotes</dt><dd>Uma foto por vez ou todas em um ZIP</dd></div>
      <div><dt>Envios</dt><dd>Nenhum. As fotos são convertidas neste dispositivo</dd></div>
    </dl>

    <h2 id="steps">Como converter HEIC para JPG</h2>
    <ol>
      <li>Abra o Shifteo e escolha <b>JPEG</b> em Formato. O botão acima faz isso por você.</li>
      <li>Solte suas fotos HEIC na página ou clique em <b>Escolher imagens</b>. Você pode adicionar quantas quiser.</li>
      <li>Arraste a linha sobre a imagem para comparar o JPEG com o original. Para a maioria das pessoas, a imagem com qualidade 80 parece igual à original.</li>
      <li>Clique em <b>Baixar</b> para salvar uma foto ou <b>Baixar tudo</b> para pegar todas as fotos em um só ZIP.</li>
    </ol>

    <h2 id="example">O que esperar</h2>
    <p>
      Convertemos um HEIC de 3840 × 2556 do porto de Symi (a foto da página inicial) com as configurações padrão.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">Arquivo</th><th scope="col" class="num">Tamanho</th></tr>
      </thead>
      <tbody>
        <tr><td>HEIC, o original</td><td class="num">2,73 MB</td></tr>
        <tr><td>JPEG, qualidade 80</td><td class="num good">2,08 MB</td></tr>
      </tbody>
    </table>
    <p>
      O tamanho varia de foto para foto. HEIC comprime mais que JPEG, então um JPEG de qualidade alta pode ficar
      maior que o HEIC original. Se precisar de um arquivo menor, reduza a qualidade ou diminua as dimensões em
      Tamanho. Você também pode salvar em WebP, que abre em qualquer navegador atual.
    </p>

    <h2 id="metadata">A localização é mantida?</h2>
    <p>
      Não. O Shifteo recria cada foto a partir dos seus pixels. O JPEG fica sem localização, câmera, data e
      outros dados ocultos do HEIC. Isso é bom na hora de compartilhar. Se você precisar manter a data em que a
      foto foi tirada, exporte a foto pelo celular ou pelo app Fotos.
    </p>

    <h2 id="live-photos">Live Photos e outros arquivos com várias imagens</h2>
    <p>
      Um arquivo HEIC pode guardar mais de uma imagem. O Shifteo converte a primeira, que no iPhone é a própria
      foto. A parte em movimento de uma Live Photo fica em um arquivo MOV separado, que a
      <RouterLink :to="href('/video')">página de vídeo</RouterLink> transforma em MP4.
    </p>

    <h2 id="iphone">Como fazer o iPhone parar de salvar em HEIC</h2>
    <p>
      Para salvar em JPG desde o começo, abra <b>Ajustes › Câmera › Formatos</b> e escolha <b>Mais Compatível</b>.
      As fotos vão ocupar mais espaço no celular. Para manter HEIC no celular e receber JPGs no computador, vá a
      <b>Ajustes › Apps › Fotos › Transferir para Mac ou PC</b> e selecione <b>Automático</b>.
    </p>

    <h2 id="private">Suas fotos ficam no seu dispositivo</h2>
    <p>
      O Shifteo converte as fotos no navegador. Elas nunca são enviadas, então ninguém mais pode vê-las ou guardá-las.
      <RouterLink :to="href('/privacy')">Como o Shifteo trata seus arquivos</RouterLink>, ou
      <RouterLink :to="href('/png-to-webp')">converter PNG para WebP</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
import OpenConverter from '@/components/OpenConverter.vue'

const sections = [
  { id: 'steps', title: 'Como converter' },
  { id: 'example', title: 'O que esperar' },
  { id: 'metadata', title: 'A localização é mantida?' },
  { id: 'live-photos', title: 'Live Photos' },
  { id: 'iphone', title: 'Como fazer o iPhone parar de salvar em HEIC' },
  { id: 'private', title: 'Suas fotos ficam no seu dispositivo' }
]
</script>
