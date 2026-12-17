# svara · स्वर

A continuous singing exercise for https://svara.eeshan.xyz. Sound and microphone analysis run together in the browser. No signup, saved microphone audio, analytics or uploads.

## Practice contract

The first view opens on a single Sa with a plain pitch guide, exercise choices, note choices, Start and controls to lower or raise the whole guide. Use the lowercase name for the tab and home screen. Keep branding, frequency units and standing instructions off the chart. Use Bhakti’s red and ivory with locally hosted Cormorant Garamond. Keep help and attribution a link away. The active microphone name and actionable errors remain available during practice.

Use the voice trace itself for feedback. White shows pitch outside the target, gold shows proximity and a thicker green stroke with a ring marks a centered, steady match. No live directional messages. Preserve the idle key-change confirmation. Classify unsmoothed pitch relative to the time-aligned target over 400 ms for holds and 260 ms for phrases. Require both small average error and low variation. Break the window on silence, missing audio, an octave jump or a new scale step. For Hold, a regular pulse around a stable center may color the target outline gold. Require about 0.8 seconds of continuous evidence with consistent cycle centers. Use the real pitch trace for the singer. This indicator cannot infer intention. It must never grant the solid green mark. These thresholds are practice choices. They do not rate expressive singing or musicianship.

Check steady tones, wobble, drift, octave errors, held offsets, real audio, glides, step changes and interruptions before sharing the renderer between the site and Mac. Verify the feedback on narrow and wide canvases, then check the bundled app and deployed site. Retain the existing audio path and practice layout.

Ordinary Start plays through the system output and requests only an exact built-in microphone ID. Never request a default, headset or unrecognized input during practice, even to obtain permission. Ignore a saved ID if a visible list contradicts it. Verify the track identity before analysis and monitor for changes. Release any mismatched stream immediately, clear the trace and keep playing the guide. Allow no headset override. Stop invalidates pending requests and observers.

The [headphone practice link](https://svara.eeshan.xyz/#headphones) selects an output independently. Use a direct AudioContext sink where supported. In Zen, call the browser’s output picker on Start and bind the selected device to a separate audio player carrying only the guide. Recheck the output after capture starts. Stop on loss or substitution of either device. A browser without either API must use the main page and the system output. No website can reserve a Bluetooth codec across other applications.

If the browser hides all input labels and no verified ID is available, leave capture off. A separate setup action stops playback. Only after the user confirms physical disconnection of headphones and external mics may setup request microphone permission without an ID. Reject known external routes, release the temporary stream before prompting reconnection and remember only the browser's local device ID. Setup does not feed the analyser. A browser may hide routing changes or change the Bluetooth profile on its own. Check physical input and output separately.

A held note uses acoustic strings throughout. The singing exercises keep the full human voice. A movement repeats without countdowns, take boundaries or scores. Pitch in cents is relative to movable Sa. The same periodic function drives reference synthesis and the drawn target. The singer trace must have no dependence on the target. Preserve out-of-tune motion, gaps, register and unvoiced sections. Time scrolls past a fixed cursor. A sustained match changes thickness and colour, then fades. Keep a bounded recent trace in memory. Stop, interruption or page exit releases the input, sound and wake lock. Ignore stale permission and switch results.

Test the phrase generator and signal detector with independent pitches, human audio, gaps, drift and rendering across seams. Test microphone routing including hidden labels, Bluetooth defaults and cancellation. Then connect the engine to the screen, check narrow and desktop layouts, validate the public asset set and use the repository Pages workflow. Verify DNS, HTTPS, shipped files, audio decoding and live interactions. Test physical routing on each actual device separately.

## Development

Serve public/ at localhost or over HTTPS. Run `node --test tests/*.test.mjs`. The site needs no runtime framework, cookies, third-party scripts or server-side processing. All assets are under public/. A phone browser's audio route is controlled by the device. No browser can guarantee separation of microphone and headphone leakage.

To rebuild public/guide.pcm, save the credited Freesound HQ MP3 previews as fs<ID>.mp3 in a private source folder. Use IDs 412456 and 223580 for the voices and 153263 and 155272 for the acoustic tanpuras. The preview URLs use https://cdn.freesound.org/previews/ followed by the first three digits, a slash and the sound ID with its account suffix. The suffixes in that order are _7941442-hq.mp3, _2065570-hq.mp3, _1859932-hq.mp3 and _1859932-hq.mp3. Run `python3 tools/guide.py /path/to/previews` with NumPy, SciPy, praat-parselmouth and ffmpeg. This verifies the original file digests. See the [credits](public/credits.html) for recording details and licenses. Keep voice.pcm for already cached older clients.

## Acoustic guide and singing

Hold, Glide, Turn and scales use filtered acoustic strings over a quiet drone. This is a melodic arrangement, not a conventional tanpura performance. The legacy attacks are never read. Rebuild the sung practice phrase with `python3 tools/sargam.py /path/to/previews`. Sargam alternates whole passes in Echo mode. The bhajan is a separate continuous song. See [credits](public/credits.html) for changes and attribution. Rights to the recording and lyrics remain with their owners.

Song loads ram.m4a on demand with ram.flac as the compatibility fallback. Its exact 32 kHz frame count must match the score. The 20 ms pitch series holds signed cents relative to the supplied register anchor. A null severs the guide and pitch-match evidence. Each lyrics row contains a display time, Devanagari, a pronunciation guide and word times, all in seconds. Preserve verse and finale offsets in the same clock. Selecting a verse seeks to it and playback continues through all following sections, then wraps to zero. Stop releases playback, input and any pending request. Echo applies only to the short sung scale.


## Speaker playback and caching

The default speaker path requests echo cancellation with noise suppression and gain control off. A backup check compares the waveform to the actual guide across possible acoustic delays. A strong copy leaves an unscored gap. The direct headphone path skips the check. WebKit can still enable a hands-free profile. Prefer the native route on iPhone when Bluetooth fidelity is essential.

Run tools/compact.sh to regenerate the two lossless banks and compact mono song from the preserved masters. Keep the shell list in public/sw.js aligned with imports and bump its cache version on each release. The worker stores only named public assets. Start the desired exercise while online before relying on offline playback. Browser storage may be evicted. No mic data is stored.

## iPhone playback and input

When output names are hidden, let the user explicitly select Headphones or Speaker. Listen never opens the microphone. Remember the selection on this origin. For Headphones keep the internal input identity checks, omit both speaker filters and abandon capture on an observable call route. WebKit can make a Bluetooth profile change invisible to the page. Provide an immediate return to playback alone. Use the song media clock on direct mobile playback and the decoded clock where speaker comparison or output pinning needs PCM. Bound startup, retry the alternate source and reject stale completions. Improve noisy pitch estimates independently of the target. Preserve actual register changes, strict green and unscored gaps. Check those behaviors first, then integrate the controls and refresh the offline shell.
