<template>
  <DocPage
    title="Licenses"
    lede="Shifteo is built on open-source software. These are the projects it ships, and their licences."
    :sections="sections"
  >
    <section v-for="group in groups" :key="group.id" class="group">
      <h2 :id="group.id">{{ group.title }}</h2>
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col" class="table__use">Used for</th>
            <th scope="col" class="table__license">Licence</th>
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

    <h2 id="notices">Notices</h2>
    <p>This software is based in part on the work of the Independent JPEG Group.</p>
    <p>
      The sample photo, “Symi houses Greece” by Jebulon, is dedicated to the public domain (CC0) and is
      <a href="https://commons.wikimedia.org/w/index.php?curid=15148239" target="_blank" rel="noreferrer noopener">on Wikimedia Commons</a>.
    </p>
    <p>
      The sample clip, “Kühlungsborn Strand lub 2025-02-14” by Lukas Beck, is licensed under
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer noopener">CC BY 4.0</a> and is
      <a href="https://commons.wikimedia.org/wiki/File:K%C3%BChlungsborn_Strand_lub_2025-02-14.webm" target="_blank" rel="noreferrer noopener">on Wikimedia Commons</a>.
      Shifteo’s copy is cut to six seconds, scaled to 1080p and re-encoded as H.264.
    </p>
    <p>The full text of each licence is in that project’s repository.</p>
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
    title: 'Image codecs',
    items: [
      { name: '@jsquash/png', description: 'PNG encoding and decoding', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/jpeg', description: 'JPEG encoding and decoding', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/webp', description: 'WebP encoding and decoding', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/avif', description: 'AVIF encoding and decoding', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/jxl', description: 'JPEG XL encoding and decoding', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: 'libheif-js', description: 'HEIC and HEIF decoding', license: 'LGPL-3.0', url: 'https://github.com/catdad-experiments/libheif-js' },
      { name: 'UTIF.js', description: 'TIFF encoding and decoding', license: 'MIT', url: 'https://github.com/photopea/UTIF.js' },
      { name: 'icojs', description: 'ICO file parsing', license: 'MIT', url: 'https://github.com/egy186/icojs' }
    ]
  },
  {
    id: 'processing',
    title: 'Image processing',
    items: [
      { name: '@jsquash/resize', description: 'Resizing', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' },
      { name: '@jsquash/oxipng', description: 'Lossless PNG optimisation', license: 'Apache-2.0', url: 'https://github.com/jamsinclair/jSquash' }
    ]
  },
  {
    id: 'video',
    title: 'Video',
    items: [
      { name: 'Mediabunny', description: 'Video reading, writing and conversion', license: 'MPL-2.0', url: 'https://github.com/Vanilagy/mediabunny' }
    ]
  },
  {
    id: 'application',
    title: 'Application',
    items: [
      { name: 'Vue', description: 'Interface framework', license: 'MIT', url: 'https://github.com/vuejs/core' },
      { name: 'Vue Router', description: 'Pages', license: 'MIT', url: 'https://github.com/vuejs/router' },
      { name: 'Pinia', description: 'State', license: 'MIT', url: 'https://github.com/vuejs/pinia' },
      { name: 'Vite', description: 'Build tooling', license: 'MIT', url: 'https://github.com/vitejs/vite' },
      { name: 'idb', description: 'Browser storage', license: 'ISC', url: 'https://github.com/jakearchibald/idb' },
      { name: 'JSZip', description: 'Zip downloads', license: 'MIT', url: 'https://github.com/Stuk/jszip' },
      { name: 'client-zip', description: 'ZIPs of videos, written as they’re made', license: 'MIT', url: 'https://github.com/Touffy/client-zip' },
      { name: 'omggif', description: 'Reads GIFs frame by frame', license: 'MIT', url: 'https://github.com/deanm/omggif' },
      { name: 'gifenc', description: 'Makes GIFs', license: 'MIT', url: 'https://github.com/mattdesl/gifenc' },
      { name: 'Archivo', description: 'Typeface', license: 'OFL-1.1', url: 'https://github.com/Omnibus-Type/Archivo' }
    ]
  }
]

const sections = [...groups.map(g => ({ id: g.id, title: g.title })), { id: 'notices', title: 'Notices' }]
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
