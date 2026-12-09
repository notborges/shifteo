<template>
  <DocPage
    title="MOV to MP4"
    lede="Turn iPhone and camera videos into MP4s that play anywhere, smaller, without uploading them."
    :sections="sections"
    :action="{ to: '/video?to=mp4', label: 'Convert MOV to MP4' }"
  >
    <p class="statement">Open Shifteo’s video page, pick MP4, add your video and export.</p>
    <OpenConverter to="/video?to=mp4">Convert MOV to MP4</OpenConverter>

    <dl class="plate">
      <div><dt>Opens</dt><dd>MOV, MP4, WebM and MKV, including iPhone videos</dd></div>
      <div><dt>Saves</dt><dd>MP4 (H.264), HEVC where the device can make it, or WebM</dd></div>
      <div><dt>Trims</dt><dd>Keep just the part you want</dd></div>
      <div><dt>Uploads</dt><dd>None. Videos are made on this device</dd></div>
    </dl>

    <h2 id="steps">How to convert MOV to MP4</h2>
    <ol>
      <li>Open Shifteo’s video page and choose <b>MP4</b> under Format. The button above does this for you.</li>
      <li>Drop your MOV onto the page, or press <b>Choose a video</b>.</li>
      <li>To keep only part of it, drag the handles at each end of the timeline, or press <b>I</b> and <b>O</b> where it should start and end.</li>
      <li>Pause anywhere and drag the line across the picture to compare that frame with the original.</li>
      <li>Press <b>Export video</b>, then <b>Download</b>. On a phone, <b>Save or share</b> puts it in your photos.</li>
    </ol>

    <h2 id="example">What to expect</h2>
    <p>
      We exported the 6-second beach clip on the video page, a 1920 × 1080 MOV at 25 frames a second, with the
      default quality of 60, in Chrome on a Mac.
    </p>
    <table class="figures">
      <thead>
        <tr><th scope="col">File</th><th scope="col" class="num">Size</th></tr>
      </thead>
      <tbody>
        <tr><td>MOV, the original</td><td class="num">9.22 MB</td></tr>
        <tr><td>MP4 (H.264), same size</td><td class="num good">3.79 MB</td></tr>
        <tr><td>MP4 (H.264), 720p</td><td class="num good">1.75 MB</td></tr>
        <tr><td>HEVC, same size</td><td class="num good">2.69 MB</td></tr>
        <tr><td>WebM (VP9), same size</td><td class="num good">2.62 MB</td></tr>
      </tbody>
    </table>
    <p>
      Each took under a second. A longer video takes about as long as it plays, or less: Shifteo uses the browser’s own
      video encoders, which run on the graphics chip on most computers and phones. Sizes vary with what’s filmed.
      Fast motion, water and leaves need more than a still scene.
    </p>

    <h2 id="formats">MP4, HEVC or WebM?</h2>
    <table class="figures">
      <thead>
        <tr><th scope="col">Format</th><th scope="col">Best for</th><th scope="col">Plays on</th></tr>
      </thead>
      <tbody>
        <tr><td class="good">MP4</td><td>Sending, sharing and editing</td><td>Everything</td></tr>
        <tr><td class="good">HEVC</td><td>Smaller files to keep or send to Apple devices</td><td>iPhones, Macs and most devices from recent years</td></tr>
        <tr><td class="good">WebM</td><td>Video on websites</td><td>Every current browser; some apps and older iPhones won’t open it</td></tr>
      </tbody>
    </table>
    <p>
      HEVC is offered only where the browser can make it, which is most Macs, iPhones and newer PCs.
    </p>

    <h2 id="original">Only change MOV to MP4</h2>
    <p>
      A MOV from an iPhone almost always holds H.264 or HEVC video, which an MP4 can hold too. Choose <b>Original</b> under
      Quality and Shifteo copies the picture into an MP4 as it is: nothing is re-encoded, nothing is lost, and it’s done
      in a moment. The file stays about the same size.
    </p>

    <h2 id="smaller">Make it small enough to send</h2>
    <p>
      For a chat app or email with a size limit, choose <b>File size</b> under Quality and pick the size to stay under.
      Shifteo works out the bitrate from the length, and if the file still comes out over, it makes it once more, a
      little smaller. Trimming and a lower resolution, like 720p, help most.
    </p>

    <h2 id="hdr">iPhone HDR videos</h2>
    <p>
      iPhones film in HDR by default. Re-encoding makes a standard video, so very bright skies and lights can look
      flatter than on the phone, and Shifteo says so when it opens an HDR video. To keep HDR, use <b>Original</b>,
      which copies the picture as it is. To stop the iPhone filming HDR, turn off
      <b>Settings › Camera › Record Video › HDR Video</b>.
    </p>

    <h2 id="limits">What won’t open</h2>
    <p>
      Browsers can’t read Apple ProRes, so ProRes videos from an iPhone Pro won’t open. Export them as HEVC or H.264
      first. HEVC and AV1 open only where the browser can play them on that device, and Shifteo says so when it can’t.
      Making video needs a browser with WebCodecs: recent Chrome, Edge and Safari, and Firefox on a computer.
    </p>

    <h2 id="private">Your videos stay on your device</h2>
    <p>
      Shifteo makes the video inside your browser. It’s never uploaded, and the place, device and date the original
      carried aren’t copied into the new file.
      <RouterLink :to="href('/privacy')">How Shifteo handles your files</RouterLink>, or
      <RouterLink :to="href('/heic-to-jpg')">convert HEIC photos to JPG</RouterLink>.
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
  { id: 'formats', title: 'MP4, HEVC or WebM?' },
  { id: 'original', title: 'Only change MOV to MP4' },
  { id: 'smaller', title: 'Small enough to send' },
  { id: 'hdr', title: 'iPhone HDR videos' },
  { id: 'limits', title: 'What won’t open' },
  { id: 'private', title: 'Your videos stay on your device' }
]
</script>
