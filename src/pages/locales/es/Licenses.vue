<template>
  <DocPage
    title="Licencias"
    lede="Shifteo se basa en software de código abierto. Estos son los proyectos que incluye y sus licencias."
    :sections="sections"
  >
    <section v-for="group in groups" :key="group.id" class="group">
      <h2 :id="group.id">{{ group.title }}</h2>
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Proyecto</th>
            <th scope="col" class="table__use">Uso</th>
            <th scope="col" class="table__license">Licencia</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in group.items" :key="item.name">
            <td><a :href="item.url" target="_blank" rel="noreferrer noopener">{{ item.name }}</a></td>
            <td class="table__use">{{ item.description }}</td>
            <td class="table__license"><span class="badge">{{ item.license }}</span></td>
          </tr>
        </tbody>
      </table>
    </section>

    <h2 id="notices">Avisos</h2>
    <p>Este software se basa en parte en el trabajo del Independent JPEG Group.</p>
    <p>
      La foto de ejemplo, «Symi houses Greece», de Jebulon, se ha cedido al dominio público (CC0) y está
      <a href="https://commons.wikimedia.org/w/index.php?curid=15148239" target="_blank" rel="noreferrer noopener">en Wikimedia Commons</a>.
    </p>
    <p>
      El vídeo de ejemplo, «Kühlungsborn Strand lub 2025-02-14», de Lukas Beck, tiene licencia
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer noopener">CC BY 4.0</a> y está
      <a href="https://commons.wikimedia.org/wiki/File:K%C3%BChlungsborn_Strand_lub_2025-02-14.webm" target="_blank" rel="noreferrer noopener">en Wikimedia Commons</a>.
      La copia de Shifteo está recortada a seis segundos, escalada a 1080p y recodificada en H.264.
    </p>
    <p>El texto completo de cada licencia está en el repositorio del proyecto.</p>
  </DocPage>
</template>

<script setup lang="ts">
import DocPage from '@/components/DocPage.vue'

interface License {
  name: string
  description: string
  license: string
  url: string
}

const groups: { id: string; title: string; items: License[] }[] = [
  {
    id: 'codecs',
    title: 'Códecs de imagen',
    items: [
      { name: '@jsquash/png', description: 'Codificación y decodificación de PNG', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/jpeg', description: 'Codificación y decodificación de JPEG', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/webp', description: 'Codificación y decodificación de WebP', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/avif', description: 'Codificación y decodificación de AVIF', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/jxl', description: 'Codificación y decodificación de JPEG XL', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: 'libheif-js', description: 'Decodificación de HEIC y HEIF', license: 'LGPL-3.0', url: 'https://github.com/catdad-experiments/libheif-js' },
      { name: 'UTIF.js', description: 'Codificación y decodificación de TIFF', license: 'MIT', url: 'https://github.com/photopea/UTIF.js' },
      { name: 'icojs', description: 'Lectura de archivos ICO', license: 'MIT', url: 'https://github.com/egy186/icojs' }
    ]
  },
  {
    id: 'processing',
    title: 'Procesamiento de imágenes',
    items: [
      { name: '@jsquash/resize', description: 'Cambio de tamaño', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/oxipng', description: 'Optimización de PNG sin pérdida', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' }
    ]
  },
  {
    id: 'video',
    title: 'Vídeo',
    items: [
      { name: 'Mediabunny', description: 'Lectura, escritura y conversión de vídeo', license: 'MPL-2.0', url: 'https://github.com/Vanilagy/mediabunny' }
    ]
  },
  {
    id: 'application',
    title: 'Aplicación',
    items: [
      { name: 'Vue', description: 'Framework de interfaz', license: 'MIT', url: 'https://github.com/vuejs/core' },
      { name: 'Vue Router', description: 'Páginas', license: 'MIT', url: 'https://github.com/vuejs/router' },
      { name: 'Pinia', description: 'Estado', license: 'MIT', url: 'https://github.com/vuejs/pinia' },
      { name: 'Vite', description: 'Herramientas de compilación', license: 'MIT', url: 'https://github.com/vitejs/vite' },
      { name: 'idb', description: 'Almacenamiento en el navegador', license: 'ISC', url: 'https://github.com/jakearchibald/idb' },
      { name: 'JSZip', description: 'Descargas en ZIP', license: 'MIT', url: 'https://github.com/Stuk/jszip' },
      { name: 'client-zip', description: 'ZIP de vídeos, escritos mientras se hacen', license: 'MIT', url: 'https://github.com/Touffy/client-zip' },
      { name: 'omggif', description: 'Lee GIF fotograma a fotograma', license: 'MIT', url: 'https://github.com/deanm/omggif' },
      { name: 'gifenc', description: 'Crea GIF', license: 'MIT', url: 'https://github.com/mattdesl/gifenc' },
      { name: 'Archivo', description: 'Tipografía', license: 'OFL-1.1', url: 'https://github.com/Omnibus-Type/Archivo' }
    ]
  }
]

const sections = [...groups.map(g => ({ id: g.id, title: g.title })), { id: 'notices', title: 'Avisos' }]
</script>

<style scoped>
.table {
  width: 100%;
  table-layout: fixed;
  margin: 14px 0 40px;
  border-collapse: collapse;
  font-size: 14.5px;
}

.table th {
  padding: 0 12px 10px 0;
  text-align: left;
  font-size: 12.5px;
  font-weight: 400;
  color: var(--screen-ink-2);
  border-bottom: 1px solid rgb(255 255 255 / 0.14);
}

.table td {
  padding: 11px 12px 11px 0;
  border-bottom: 1px solid rgb(255 255 255 / 0.07);
  vertical-align: baseline;
}

.table a {
  font-weight: 550;
  color: var(--screen-ink);
  text-decoration: none;
}

.table a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.table th:first-child {
  width: 34%;
}

.table__use {
  color: rgb(236 236 231 / 0.7);
}

.table__license {
  width: 104px;
  text-align: right;
  white-space: nowrap;
  padding-right: 0 !important;
}

.badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--screen-ink);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.16);
}

@media (max-width: 640px) {
  .table__use {
    display: none;
  }
}
</style>
