<template>
  <DocPage
    title="PNG para WebP"
    lede="Reduza seus PNGs a um terço do tamanho para usar na web, mantendo todos os pixels e a transparência."
    :sections="sections"
    :action="{ to: '/?to=webp&mode=lossless', label: 'Converter PNG para WebP' }"
  >
    <p class="statement">Escolha WebP e Sem perdas, adicione seus arquivos PNG e salve.</p>
    <OpenConverter to="/?to=webp&mode=lossless">Converter PNG para WebP</OpenConverter>

    <dl class="plate">
      <div><dt>Sem perdas</dt><dd>Cada pixel fica igual ao do PNG</dd></div>
      <div><dt>Transparência</dt><dd>Mantida, com ou sem perdas</dd></div>
      <div><dt>Abre em</dt><dd>Todos os navegadores atuais e a maioria dos apps de imagem</dd></div>
      <div><dt>Envios</dt><dd>Nenhum. Os arquivos são convertidos neste dispositivo</dd></div>
    </dl>

    <h2 id="steps">Como converter PNG para WebP</h2>
    <ol>
      <li>Abra o Shifteo, escolha <b>WebP</b> em Formato e <b>Sem perdas</b> em Qualidade. O botão acima faz as duas coisas.</li>
      <li>Solte seus arquivos PNG na página ou clique em <b>Escolher imagens</b>. Você pode adicionar quantos quiser.</li>
      <li>Veja o novo tamanho abaixo de cada imagem e compare com o original.</li>
      <li>Clique em <b>Baixar</b> para salvar um arquivo ou <b>Baixar tudo</b> para pegar todos os arquivos em um só ZIP.</li>
    </ol>

    <h2 id="example">O que medimos</h2>
    <table class="figures">
      <thead>
        <tr>
          <th scope="col">Imagem</th>
          <th scope="col" class="num">PNG</th>
          <th scope="col" class="num">WebP sem perdas</th>
          <th scope="col" class="num">WebP com qualidade 80</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Captura de tela <span class="note">2880 × 1800</span></td><td class="num">337 KB</td><td class="num good">107 KB</td><td class="num">123 KB</td></tr>
        <tr><td>Ícone transparente <span class="note">512 × 512</span></td><td class="num">10,5 KB</td><td class="num good">3,6 KB</td><td class="num">3,8 KB</td></tr>
      </tbody>
    </table>
    <p>
      Ao abrir, os dois arquivos sem perdas mostram exatamente os mesmos pixels e a mesma transparência dos
      PNGs, com um terço do tamanho. Para capturas de tela, ícones e outros gráficos simples, o WebP sem perdas
      muitas vezes fica tão pequeno quanto a versão com perdas. Assim, você pode manter a qualidade. Para fotos
      salvas em PNG, experimente a qualidade 80. O arquivo costuma ficar bem menor e parece igual para a maioria
      das pessoas.
    </p>

    <h2 id="transparency">A transparência é mantida?</h2>
    <p>
      Sim. O formato WebP aceita transparência, e o Shifteo a mantém em arquivos com ou sem perdas. No ícone
      acima, todos os pixels transparentes e semitransparentes ficaram exatamente iguais nas duas configurações.
    </p>

    <h2 id="keep-png">Quando manter PNG</h2>
    <p>
      Mantenha PNG quando for usar o arquivo onde WebP não é aceito. Alguns exemplos são programas antigos,
      formulários de envio que só aceitam PNG ou JPEG e ícones de apps ou sites em plataformas que exigem PNG.
      Para uma página da web, WebP é a melhor opção.
    </p>

    <h2 id="private">Seus arquivos ficam no seu dispositivo</h2>
    <p>
      O Shifteo converte os arquivos no navegador. Eles nunca são enviados.
      <RouterLink :to="href('/privacy')">Como o Shifteo trata seus arquivos</RouterLink>, ou
      <RouterLink :to="href('/heic-to-jpg')">converter HEIC para JPG</RouterLink>.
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
  { id: 'example', title: 'O que medimos' },
  { id: 'transparency', title: 'A transparência é mantida?' },
  { id: 'keep-png', title: 'Quando manter PNG' },
  { id: 'private', title: 'Seus arquivos ficam no seu dispositivo' }
]
</script>
