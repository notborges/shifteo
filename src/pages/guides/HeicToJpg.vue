<template>
  <DocPage
    title="HEIC to JPG"
    lede="Turn iPhone photos into JPGs that open anywhere, without uploading them."
    :sections="sections"
    :action="{ to: '/?to=jpeg', label: 'Convert HEIC to JPG' }"
  >
    <p class="statement">Open Shifteo, pick JPEG, add your HEIC photos and save.</p>
    <OpenConverter to="/?to=jpeg">Convert HEIC to JPG</OpenConverter>

    <dl class="plate">
      <div><dt>Opens</dt><dd>HEIC and HEIF photos from iPhone, iPad and other cameras</dd></div>
      <div><dt>Saves</dt><dd>JPEG, or WebP, AVIF, PNG and more</dd></div>
      <div><dt>Batches</dt><dd>One photo at a time, or all of them in a ZIP</dd></div>
      <div><dt>Uploads</dt><dd>None. Photos are converted on this device</dd></div>
    </dl>

    <h2 id="steps">How to convert HEIC to JPG</h2>
    <ol>
      <li>Open Shifteo and choose <b>JPEG</b> under Format. The button above does this for you.</li>
      <li>Drop your HEIC photos onto the page, or press <b>Choose images</b>. You can add as many as you like.</li>
      <li>Drag the line across the picture to compare the JPEG with the original. Quality 80 looks the same as the original to most people.</li>
      <li>Press <b>Download</b> for one photo, or <b>Download all</b> to get every photo in one ZIP.</li>
    </ol>

    <h2 id="example">What to expect</h2>
    <p>
      We converted a 3840 × 2556 HEIC of Symi harbour (the photo on the home page) with the default settings.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">File</th><th scope="col" class="num">Size</th></tr>
      </thead>
      <tbody>
        <tr><td>HEIC, the original</td><td class="num">2.73 MB</td></tr>
        <tr><td>JPEG, quality 80</td><td class="num good">2.08 MB</td></tr>
      </tbody>
    </table>
    <p>
      Sizes vary from photo to photo. HEIC packs a picture more tightly than JPEG, so a JPEG at a high quality can
      come out larger than the HEIC it was made from. If you need it smaller, lower the quality, make it smaller in
      Size, or save WebP instead, which every current browser opens.
    </p>

    <h2 id="metadata">Is the location kept?</h2>
    <p>
      No. Shifteo rebuilds every photo from its pixels, so the JPEG carries no location, camera, date or other hidden
      details from the HEIC. That’s good for sharing. If you need to keep the date a photo was taken, export it from
      your phone or Photos app instead.
    </p>

    <h2 id="live-photos">Live Photos and other multi-image files</h2>
    <p>
      A HEIC file can hold more than one picture. Shifteo converts the first one, which on an iPhone is the photo
      itself. The moving part of a Live Photo is a separate MOV file, which the
      <RouterLink :to="href('/video')">video page</RouterLink> can turn into an MP4.
    </p>

    <h2 id="iphone">Stop your iPhone saving HEIC</h2>
    <p>
      To get JPGs from the start, open <b>Settings › Camera › Formats</b> and choose <b>Most Compatible</b>. Photos
      take more space on the phone that way. To keep HEIC on the phone but get JPGs on a computer, set
      <b>Settings › Apps › Photos › Transfer to Mac or PC</b> to <b>Automatic</b>.
    </p>

    <h2 id="private">Your photos stay on your device</h2>
    <p>
      Shifteo converts the photos inside your browser. They are never uploaded, so nobody else can see or keep them.
      <RouterLink :to="href('/privacy')">How Shifteo handles your files</RouterLink>, or
      <RouterLink :to="href('/png-to-webp')">convert PNG to WebP</RouterLink>.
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
  { id: 'example', title: 'What to expect' },
  { id: 'metadata', title: 'Is the location kept?' },
  { id: 'live-photos', title: 'Live Photos' },
  { id: 'iphone', title: 'Stop your iPhone saving HEIC' },
  { id: 'private', title: 'Your photos stay on your device' }
]
</script>
