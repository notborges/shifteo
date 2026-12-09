<template>
  <DocPage
    title="Guides"
    lede="Which image and video format to save to, and how to do common conversions. Tested in Shifteo."
    :sections="sections"
  >
    <p class="statement">For a website, save WebP. To send a photo anywhere, save JPEG. For video, save MP4.</p>

    <h2 id="formats">Which image format to use</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Format</th><th scope="col">Best for</th><th scope="col">Opens in</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">WebP</td><td>Photos and graphics on websites</td><td>Every current browser and most apps</td></tr>
        <tr><td class="good">AVIF</td><td>The smallest photos. Slower to make</td><td>Current browsers, fewer apps</td></tr>
        <tr><td class="good">JPEG</td><td>Photos to send, share or print</td><td>Everything</td></tr>
        <tr><td class="good">PNG</td><td>Screenshots, icons and exact pixels</td><td>Everything</td></tr>
        <tr><td class="good">JPEG XL</td><td>Small, exact archives</td><td>Few apps yet</td></tr>
      </tbody>
    </table>
    <p>
      Every format except JPEG keeps transparency. WebP, AVIF and JPEG XL can also be lossless, keeping every pixel.
    </p>


    <h2 id="video">Which video format to use</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Format</th><th scope="col">Best for</th><th scope="col">Plays on</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Sending, sharing and editing</td><td>Everything</td></tr>
        <tr><td class="good">HEVC</td><td>Smaller files to keep or send to Apple devices</td><td>iPhones, Macs and most recent devices</td></tr>
        <tr><td class="good">WebM</td><td>Video on websites</td><td>Every current browser</td></tr>
        <tr><td class="good">GIF</td><td>Short loops for chats, docs and issues</td><td>Everything, with no sound</td></tr>
        <tr><td class="good">WebP</td><td>Short loops on websites, much smaller than a GIF</td><td>Every current browser, with no sound</td></tr>
        <tr><td class="good">M4A</td><td>Keeping only the sound</td><td>Everything</td></tr>
      </tbody>
    </table>
    <p>
      MP4 here means H.264 video in an MP4 file. HEVC also comes as an MP4, about a third smaller, and Shifteo offers it
      where the device can make it. GIFs and WebPs loop forever and have no sound; M4A keeps only the sound.
    </p>
    <h2 id="guides">Guides</h2>
    <ul class="guides">
      <li>
        <RouterLink :to="href('/heic-to-jpg')">HEIC to JPG</RouterLink>
        <span>Turn iPhone photos into JPGs that open anywhere.</span>
      </li>
      <li>
        <RouterLink :to="href('/png-to-webp')">PNG to WebP</RouterLink>
        <span>A third of the size, with every pixel and the transparency kept.</span>
      </li>
      <li>
        <RouterLink :to="href('/mov-to-mp4')">MOV to MP4</RouterLink>
        <span>Make iPhone and camera videos smaller, in a format that plays anywhere.</span>
      </li>
      <li>
        <RouterLink :to="href('/privacy')">Privacy</RouterLink>
        <span>Why your images and videos never leave your device.</span>
      </li>
    </ul>
  </DocPage>
</template>

<script setup lang="ts">
import { href } from '@/i18n'
import { RouterLink } from 'vue-router'
import DocPage from '@/components/DocPage.vue'

const sections = [
  { id: 'formats', title: 'Image formats' },
  { id: 'video', title: 'Video formats' },
  { id: 'guides', title: 'Guides' }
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
