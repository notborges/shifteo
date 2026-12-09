<template>
  <DocPage
    title="Privacy"
    lede="No account, no uploads and no tracking. Here’s what that means in practice."
    :sections="sections"
  >
    <p class="statement">Your images and videos never leave this device.</p>

    <dl class="plate">
      <div><dt>Uploads</dt><dd>None. Images and videos are made inside this browser tab.</dd></div>
      <div><dt>Account</dt><dd>None. There’s nothing to sign up for.</dd></div>
      <div><dt>Tracking</dt><dd>None. No analytics, ads or third-party scripts.</dd></div>
      <div><dt>Storage</dt><dd>This browser only. Images go after 24 hours, videos sooner.</dd></div>
      <div><dt>Metadata</dt><dd>Removed from every file you save.</dd></div>
    </dl>

    <h2 id="device">Everything happens on your device</h2>
    <p>
      Shifteo converts images inside this browser tab, with WebAssembly codecs running in background workers, and
      makes videos with the browser’s own video encoders (WebCodecs), on the graphics chip where there is one.
      Your images and videos are never sent to a server, so nobody else can see them, keep them or train on them.
      Once the page has loaded, it keeps working without an internet connection.
    </p>

    <h2 id="offline">It works offline</h2>
    <p>
      Your first visit to any page downloads Shifteo and all of its converters, about 20 MB, and your browser keeps
      a copy. After that, Shifteo opens and converts without an internet connection, every format included.
      To check, open Shifteo once, turn on airplane mode, reload and convert a picture. If your browser clears this
      site’s data, the next visit downloads it again.
    </p>

    <h2 id="storage">What’s stored, and for how long</h2>
    <p>
      So a reload doesn’t lose your work, Shifteo keeps the images you add and your settings in this browser’s
      own storage (IndexedDB and local storage). None of it leaves your device. Stored images are deleted after
      24 hours, when you press Clear, or when you clear this site’s data in your browser.
    </p>
    <p>
      Videos are too big to keep for a reload, so only your video settings are saved. While a video exports, the new
      file is written to this browser’s private storage, so a long one doesn’t have to fit in memory. It’s deleted when
      you close the video or open another, and one left behind by a closed tab is deleted on a later visit.
    </p>

    <h2 id="metadata">Metadata is removed</h2>
    <p>
      Every image is rebuilt from its pixels, and every video is written into a new file without the original’s
      metadata, so the files you save carry no location, camera, date or other hidden details from the originals.
    </p>

    <h2 id="tracking">No tracking</h2>
    <p>
      There are no analytics, no ads and no third-party scripts. The fonts are served from this site.
      Shifteo doesn’t collect names, email addresses or anything about your files.
    </p>

    <h2 id="source">Check it yourself</h2>
    <p>
      You don’t have to take our word for it. Shifteo is open source, and
      <a :href="SOURCE_REPOSITORY_URL" target="_blank" rel="noopener">all of its code is on GitHub</a>.
    </p>
  </DocPage>
</template>

<script setup lang="ts">
import DocPage from '@/components/DocPage.vue'
import { SOURCE_REPOSITORY_URL } from '@/constants/site'

const sections = [
  { id: 'device', title: 'Everything happens on your device' },
  { id: 'offline', title: 'It works offline' },
  { id: 'storage', title: 'What’s stored, and for how long' },
  { id: 'metadata', title: 'Metadata is removed' },
  { id: 'tracking', title: 'No tracking' },
  { id: 'source', title: 'Check it yourself' }
]
</script>
