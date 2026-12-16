# svara · स्वर

A continuous, voice-led singing exercise for https://svara.eeshan.xyz. Sound and microphone analysis run together in the browser. No signup, saved microphone audio, analytics or uploads.

## Practice contract

The first view opens on a single Sa with a plain pitch guide, exercise choices, note choices, Start and controls to lower or raise the whole guide. Use the lowercase name for the tab and home screen. Keep branding, frequency units and standing instructions off the chart. Use Bhakti’s red and ivory with locally hosted Cormorant Garamond. Keep help and attribution a link away. The active microphone name and actionable errors remain available during practice.

On a held note only, give a short directional cue after a consistent deviation. A voice below the guide needs to go higher and vice versa. Clear the cue on silence, a match, a new exercise or Stop. Follow the moving trace for other exercises. Keep the existing microphone and playback lifecycle throughout.

Ordinary Start plays through the system output and requests only an exact built-in microphone ID. Never request a default, headset or unrecognized input during practice, even to obtain permission. Ignore a saved ID if a visible list contradicts it. Verify the track identity before analysis and monitor for changes. Release any mismatched stream immediately, clear the trace and keep playing the guide. Allow no headset override. Stop invalidates pending requests and observers.

The [headphone practice link](https://svara.eeshan.xyz/#headphones) selects an output independently. Use a direct AudioContext sink where supported. In Zen, call the browser’s output picker on Start and bind the selected device to a separate audio player carrying only the guide. Recheck the output after capture starts. Stop on loss or substitution of either device. A browser without either API must use the main page and the system output. No website can reserve a Bluetooth codec across other applications.

If the browser hides all input labels and no verified ID is available, leave capture off. A separate setup action stops playback. Only after the user confirms physical disconnection of headphones and external mics may setup request microphone permission without an ID. Reject known external routes, release the temporary stream before prompting reconnection and remember only the browser's local device ID. Setup does not feed the analyser. A browser may hide routing changes or change the Bluetooth profile on its own. Check physical input and output separately.

One uninterrupted note has a human consonant and a sustained vowel with no repeated attack. A movement repeats without countdowns, take boundaries or scores. Pitch in cents is relative to movable Sa. The same periodic function drives reference synthesis and the drawn target. The singer trace must have no dependence on the target. Preserve out-of-tune motion, gaps, register and unvoiced sections. Time scrolls past a fixed cursor. A sustained match changes thickness and colour, then fades. Keep a bounded recent trace in memory. Stop, interruption or page exit releases the input, sound and wake lock. Ignore stale permission and switch results.

Test the phrase generator and signal detector with independent pitches, human audio, gaps, drift and rendering across seams. Test microphone routing including hidden labels, Bluetooth defaults and cancellation. Then connect the engine to the screen, check narrow and desktop layouts, validate the public asset set and use the repository Pages workflow. Verify DNS, HTTPS, shipped files, audio decoding and live interactions. Test physical routing on each actual device separately.

## Development

Serve public/ at localhost or over HTTPS. Run `node --test tests/*.test.mjs`. The site needs no runtime framework, cookies, third-party scripts or server-side processing. All assets are under public/. A phone browser's audio route is controlled by the device. No browser can guarantee separation of microphone and headphone leakage.

To rebuild the voice bank, put the two attributed Freesound HQ previews next to one another as fs412456.mp3 and fs223580.mp3 outside the publication folder. The URLs are https://cdn.freesound.org/previews/412/412456_7941442-hq.mp3 and https://cdn.freesound.org/previews/223/223580_2065570-hq.mp3. Use Python 3 with NumPy, SciPy and ffmpeg, then run `python3 tools/voices.py /path/to/previews` from this directory. Each 16-bit mono entry has a 6200-sample original onset region and 32 phase-aligned 128-sample vowel periods. Link and license details are in [the credits](public/credits.html). The sustained voice is a sample instrument. Smooth turns are exercises, not transcriptions or scores for specific rāgas.
