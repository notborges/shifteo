<template>
  <DocPage
    title="MOV para MP4"
    lede="Transforme vídeos do iPhone e de câmeras em MP4s que abrem em qualquer lugar, menores, sem enviar os arquivos."
    :sections="sections"
    :action="{ to: '/video?to=mp4', label: 'Converter MOV para MP4' }"
  >
    <p class="statement">Abra a página de vídeo do Shifteo, escolha MP4, adicione seu vídeo e exporte.</p>
    <OpenConverter to="/video?to=mp4">Converter MOV para MP4</OpenConverter>

    <dl class="plate">
      <div><dt>Abre</dt><dd>MOV, MP4, WebM e MKV, inclusive vídeos do iPhone</dd></div>
      <div><dt>Salva em</dt><dd>MP4 (H.264), HEVC onde o aparelho consegue gerar, ou WebM</dd></div>
      <div><dt>Corta</dt><dd>Fique só com o trecho que quiser</dd></div>
      <div><dt>Envios</dt><dd>Nenhum. Os vídeos são gerados neste dispositivo</dd></div>
    </dl>

    <h2 id="steps">Como converter MOV para MP4</h2>
    <ol>
      <li>Abra a página de vídeo do Shifteo e escolha <b>MP4</b> em Formato. O botão acima faz isso por você.</li>
      <li>Solte o MOV na página ou clique em <b>Escolher um vídeo</b>.</li>
      <li>Para ficar só com um trecho, arraste as alças nas pontas da linha do tempo, ou aperte <b>I</b> e <b>O</b> onde ele deve começar e terminar.</li>
      <li>Pause em qualquer ponto e arraste a linha sobre a imagem para comparar esse quadro com o original.</li>
      <li>Clique em <b>Exportar vídeo</b> e depois em <b>Baixar</b>. No celular, <b>Salvar ou compartilhar</b> coloca o vídeo nas suas fotos.</li>
    </ol>

    <h2 id="example">O que esperar</h2>
    <p>
      Exportamos o clipe de 6 segundos da praia, o da página de vídeo, um MOV de 1920 × 1080 a 25 quadros por segundo,
      com a qualidade padrão de 60, no Chrome em um Mac.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">Arquivo</th><th scope="col" class="num">Tamanho</th></tr>
      </thead>
      <tbody>
        <tr><td>MOV, o original</td><td class="num">9,22 MB</td></tr>
        <tr><td>MP4 (H.264), mesmo tamanho</td><td class="num good">3,79 MB</td></tr>
        <tr><td>MP4 (H.264), 720p</td><td class="num good">1,75 MB</td></tr>
        <tr><td>HEVC, mesmo tamanho</td><td class="num good">2,69 MB</td></tr>
        <tr><td>WebM (VP9), mesmo tamanho</td><td class="num good">2,62 MB</td></tr>
      </tbody>
    </table>
    <p>
      Cada um levou menos de um segundo. Um vídeo mais longo leva mais ou menos o tempo que dura, ou menos: o Shifteo
      usa os codificadores de vídeo do próprio navegador, que rodam no chip gráfico na maioria dos computadores e
      celulares. O tamanho varia com o que foi filmado. Movimento rápido, água e folhas pedem mais do que uma cena parada.
    </p>

    <h2 id="formats">MP4, HEVC ou WebM?</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Formato</th><th scope="col">Melhor para</th><th scope="col">Abre em</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Enviar, compartilhar e editar</td><td>Tudo</td></tr>
        <tr><td class="good">HEVC</td><td>Arquivos menores para guardar ou mandar para aparelhos Apple</td><td>iPhones, Macs e a maioria dos aparelhos recentes</td></tr>
        <tr><td class="good">WebM</td><td>Vídeo em sites</td><td>Todos os navegadores atuais; alguns apps e iPhones antigos não abrem</td></tr>
      </tbody>
    </table>
    <p>
      O HEVC só aparece onde o navegador consegue gerá-lo, o que inclui a maioria dos Macs, iPhones e PCs mais novos.
    </p>

    <h2 id="original">Só trocar MOV por MP4</h2>
    <p>
      Um MOV do iPhone quase sempre traz vídeo H.264 ou HEVC, que um MP4 também comporta. Escolha <b>Original</b> em
      Qualidade e o Shifteo copia a imagem para um MP4 como está: nada é recodificado, nada se perde e fica pronto na
      hora. O arquivo continua mais ou menos do mesmo tamanho.
    </p>

    <h2 id="smaller">Pequeno o bastante para enviar</h2>
    <p>
      Para um app de mensagens ou e-mail com limite de tamanho, escolha <b>Peso</b> em Qualidade e o tamanho que não
      pode passar. O Shifteo calcula a taxa de bits pela duração e, se o arquivo ainda passar do limite, gera de novo,
      um pouco menor. Cortar o vídeo e baixar a resolução, para 720p por exemplo, é o que mais ajuda.
    </p>

    <h2 id="hdr">Vídeos HDR do iPhone</h2>
    <p>
      O iPhone filma em HDR por padrão. Ao recodificar, sai um vídeo comum, então céus e luzes muito claros podem
      ficar mais apagados do que no celular, e o Shifteo avisa quando abre um vídeo HDR. Para manter o HDR, use
      <b>Original</b>, que copia a imagem como está. Para o iPhone parar de filmar em HDR, desative
      <b>Ajustes › Câmera › Gravar Vídeo › Vídeo HDR</b>.
    </p>

    <h2 id="limits">O que não abre</h2>
    <p>
      Navegadores não leem Apple ProRes, então vídeos ProRes de um iPhone Pro não abrem. Exporte-os antes como HEVC ou
      H.264. HEVC e AV1 só abrem onde o navegador consegue reproduzi-los naquele aparelho, e o Shifteo avisa quando não
      dá. Para gerar vídeo é preciso um navegador com WebCodecs: Chrome, Edge e Safari recentes, e o Firefox no
      computador.
    </p>

    <h2 id="private">Seus vídeos ficam no seu dispositivo</h2>
    <p>
      O Shifteo gera o vídeo dentro do navegador. Ele nunca é enviado, e o local, o aparelho e a data que o original
      trazia não são copiados para o novo arquivo.
      <RouterLink :to="href('/privacy')">Como o Shifteo trata seus arquivos</RouterLink>, ou
      <RouterLink :to="href('/heic-to-jpg')">converta fotos HEIC para JPG</RouterLink>.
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
  { id: 'formats', title: 'MP4, HEVC ou WebM?' },
  { id: 'original', title: 'Só trocar MOV por MP4' },
  { id: 'smaller', title: 'Pequeno para enviar' },
  { id: 'hdr', title: 'Vídeos HDR do iPhone' },
  { id: 'limits', title: 'O que não abre' },
  { id: 'private', title: 'Seus vídeos ficam com você' }
]
</script>
