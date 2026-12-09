<template>
  <DocPage
    title="PNG to WebP"
    lede="Make PNGs a third of the size for the web, and keep every pixel and their transparency."
    :sections="sections"
    :action="{ to: '/?to=webp&mode=lossless', label: 'Convert PNG to WebP' }"
  >
    <p class="statement">Pick WebP and Lossless, add your PNGs and save.</p>
    <OpenConverter to="/?to=webp&mode=lossless">Convert PNG to WebP</OpenConverter>

    <dl class="plate">
      <div><dt>Lossless</dt><dd>Every pixel the same as the PNG</dd></div>
      <div><dt>Transparency</dt><dd>Kept, lossless or not</dd></div>
      <div><dt>Opens in</dt><dd>Every current browser and most image apps</dd></div>
      <div><dt>Uploads</dt><dd>None. Files are converted on this device</dd></div>
    </dl>

    <h2 id="steps">How to convert PNG to WebP</h2>
    <ol>
      <li>Open Shifteo, choose <b>WebP</b> under Format and <b>Lossless</b> under Quality. The button above does both.</li>
      <li>Drop your PNGs onto the page, or press <b>Choose images</b>. You can add as many as you like.</li>
      <li>Check the new size under each picture, and compare it with the original.</li>
      <li>Press <b>Download</b> for one file, or <b>Download all</b> to get every file in one ZIP.</li>
    </ol>

    <h2 id="example">What we measured</h2>
    <table class="figures">
      <thead>
        <tr>
          <th scope="col">Image</th>
          <th scope="col" class="num">PNG</th>
          <th scope="col" class="num">Lossless WebP</th>
          <th scope="col" class="num">WebP at 80</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Screenshot <span class="note">2880 × 1800</span></td><td class="num">337 KB</td><td class="num good">107 KB</td><td class="num">123 KB</td></tr>
        <tr><td>Transparent icon <span class="note">512 × 512</span></td><td class="num">10.5 KB</td><td class="num good">3.6 KB</td><td class="num">3.8 KB</td></tr>
      </tbody>
    </table>
    <p>
      Both lossless files decode to exactly the same pixels and transparency as the PNGs, and they are a third of the
      size. For screenshots, icons and other flat graphics, lossless WebP is often as small as the lossy kind, so
      there’s nothing to give up. For photos saved as PNG, try quality 80: it is usually far smaller, and looks the
      same to most people.
    </p>

    <h2 id="transparency">Is transparency kept?</h2>
    <p>
      Yes. WebP has its own transparency, and Shifteo keeps it in lossless and lossy files alike. In the icon above,
      every transparent and semi-transparent pixel came out exactly as it went in, at both settings.
    </p>

    <h2 id="keep-png">When to keep PNG</h2>
    <p>
      Keep PNG when the file goes somewhere that doesn’t accept WebP: some older programs, upload forms that only
      take PNG or JPEG, and app and site icons, where platforms ask for PNG. For a web page, WebP is the better
      choice.
    </p>

    <h2 id="private">Your files stay on your device</h2>
    <p>
      Shifteo converts files inside your browser. They are never uploaded.
      <RouterLink :to="href('/privacy')">How Shifteo handles your images</RouterLink>, or
      <RouterLink :to="href('/heic-to-jpg')">convert HEIC to JPG</RouterLink>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'
import OpenConverter from '@/components/OpenConverter.vue'

const sections = [
  { id: 'steps', title: 'How to convert' },
  { id: 'example', title: 'What we measured' },
  { id: 'transparency', title: 'Is transparency kept?' },
  { id: 'keep-png', title: 'When to keep PNG' },
  { id: 'private', title: 'Your files stay on your device' }
]
</script>
