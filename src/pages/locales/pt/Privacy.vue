<template>
  <DocPage
    title="Privacidade"
    lede="Sem conta, sem envios e sem rastreamento. Veja o que isso significa na prática."
    :sections="sections"
  >
    <p class="statement">Suas imagens nunca saem deste dispositivo.</p>

    <dl class="plate">
      <div><dt>Envios</dt><dd>Nenhum. As imagens são convertidas nesta aba do navegador.</dd></div>
      <div><dt>Conta</dt><dd>Nenhuma. Você não precisa se cadastrar.</dd></div>
      <div><dt>Rastreamento</dt><dd>Nenhum. Sem análise de tráfego, anúncios ou scripts de terceiros.</dd></div>
      <div><dt>Armazenamento</dt><dd>Só neste navegador, com exclusão após 24 horas.</dd></div>
      <div><dt>Metadados</dt><dd>Removidos de todos os arquivos que você salva.</dd></div>
    </dl>

    <h2 id="device">Tudo acontece no seu dispositivo</h2>
    <p>
      O Shifteo converte imagens nesta aba do navegador, com codecs WebAssembly executados em segundo plano por
      workers. Suas imagens nunca são enviadas a um servidor, então ninguém mais pode vê-las, guardá-las ou
      usá-las para treinar modelos. Depois de carregar, a página continua funcionando sem internet.
    </p>

    <h2 id="offline">Funciona offline</h2>
    <p>
      Na primeira visita a qualquer página, o navegador baixa o Shifteo e todos os seus conversores, cerca de 20
      MB, e guarda uma cópia. Depois disso, o Shifteo abre e converte em todos os formatos sem internet. Para
      testar, abra o Shifteo uma vez, ative o modo avião, recarregue a página e converta uma imagem. Se o
      navegador apagar os dados deste site, ele baixa tudo de novo na próxima visita.
    </p>

    <h2 id="storage">O que fica armazenado e por quanto tempo</h2>
    <p>
      Para você não perder seu trabalho ao recarregar a página, o Shifteo guarda as imagens que você adiciona e
      suas configurações no armazenamento do navegador (IndexedDB e armazenamento local). Nada sai do seu
      dispositivo. As imagens armazenadas são apagadas depois de 24 horas, quando você clica em Limpar ou quando
      apaga os dados deste site no navegador.
    </p>

    <h2 id="metadata">Os metadados são removidos</h2>
    <p>
      Cada imagem é recriada a partir dos seus pixels. Os arquivos que você salva ficam sem localização, câmera,
      data e outros dados ocultos dos originais.
    </p>

    <h2 id="tracking">Sem rastreamento</h2>
    <p>
      Não há análise de tráfego, anúncios nem scripts de terceiros. As fontes vêm deste site. O Shifteo não
      coleta nomes, endereços de e-mail nem dados sobre suas imagens.
    </p>

    <h2 id="source">Confira por conta própria</h2>
    <p>
      Você não precisa confiar só na nossa palavra. O Shifteo é de código aberto e
      <a :href="SOURCE_REPOSITORY_URL" target="_blank" rel="noopener">todo o código está no GitHub</a>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import DocPage from '@/components/DocPage.vue'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'

const sections = [
  { id: 'device', title: 'Tudo acontece no seu dispositivo' },
  { id: 'offline', title: 'Funciona offline' },
  { id: 'storage', title: 'O que fica armazenado e por quanto tempo' },
  { id: 'metadata', title: 'Os metadados são removidos' },
  { id: 'tracking', title: 'Sem rastreamento' },
  { id: 'source', title: 'Confira por conta própria' }
]
</script>
