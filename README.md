# muted.mov

Millions of glittering grains that move to whatever you're listening to.

![A black hole, its disc made of the music's spectrum](images/black-hole.jpg)

**[Open it in your browser](https://muted.mov)**, or get **Tonoscope**, the Windows version, from the [releases page](https://github.com/feverdreamy/muted.mov/releases/latest). The Windows version hears everything your PC plays by itself, so there is nothing to connect.

> **Flashing:** fast music can make bright parts of the picture flash quickly. If that affects you, switch on **Gentle light** in Settings, Light. It softens flashes, but it can't promise that nobody is affected.

## Get it for Windows

1. Download **Tonoscope-windows.zip** from the [releases page](https://github.com/feverdreamy/muted.mov/releases/latest) and unpack it anywhere.
2. Open **Start Tonoscope**.
3. Play some music.

It isn't signed, so Windows may warn you the first time. Choose **More info**, then **Run anyway**, if you're happy to. Everything it runs is in this repository. To remove it, delete the folder. If Windows wouldn't let it save there, its settings are in `%APPDATA%\Tonoscope`.

It needs Windows 10 or 11 and a graphics card with WebGPU. With a slower card it draws fewer grains.

## In the browser

Chrome or Edge on a computer works best. Go in, press **Connect a tab**, choose the tab your music is in and leave **Also share tab audio** on. You can also play a song file or use the microphone. Sound is only listened to on your own computer; nothing is recorded or sent.

Add a scene's name to go straight to it, like [muted.mov/#blackhole](https://muted.mov/#blackhole). All scenes has a button that copies the link.

## Run it from the source

It is plain JavaScript and WebGPU shaders, with no build step.

```
npm install
npm start          the Windows version
npm run web        the web version, on your own computer
```

- `desktop`: the Windows version, in Electron. Each world is one file in `desktop/js/worlds`.
- `web`: the site, exactly as it is online. The two share most of their files.

## The worlds

Press its number to go there, and press it again for another version of the same place.

| Key | World | When the music drops |
|---|---|---|
| 1 | **The Falls**: grains and water pour over crystal columns into a sounding pool | gravity turns over, and the falls stream up into the sky |
| 2 | **The Wind Tree**: 84,000 leaves on the wind, dead leaves on the ground, sap climbing the trunk | every leaf flies off as a flock, then finds its own twig again |
| 3 | **The Dunes**: glittering sand under an eclipse, with a pattern singing in the hollow | the sand rises and stands around the sun as one great figure |
| 4 | **The Clockwork**: gears that really mesh, one tooth to a beat, and 48 pistons, one for each band of sound | the gears lift apart into an orrery |
| 5 | **The Deep**: a jellyfish that swims on the beat, with sound running down its tentacles | something much bigger swims past |
| 6 | **Event Horizon**: a black hole that bends the light around it, its disc made of the spectrum | it swallows itself and a galaxy comes out |
| 7 | **The Lotus**: silence closes it, music opens it, and each petal carries the pattern of the note | it comes apart into butterflies |
| 8 | **The Cascade**: three singing plates that spill down the creases of their own patterns | a second one comes down to meet it, upside down |
| 9 | the fractals, below; press again for the next one | |
| 0 | the plates and shapes, one after another | the pattern lifts off and stands up as a tower of light |

## The fractals

Patterns made of smaller copies of themselves. Scroll in and new detail grows out of the old. The first three never run out, for as long as you care to fall; in Silk you end up among its finest threads. Each comes in three colour versions.

| Fractal | When the music drops |
|---|---|
| **Mandala**: a rosette whose every petal holds a rosette, whose petals hold rosettes, in gold rope and set stones. It grows new petals and colours as the song changes | copies of it leave in a spiral and close into a ball |
| **Indra's Net**: rings within rings, strung with cut stones, each filled with slowly turning lace | the net closes into a globe and you dive through ring after ring |
| **Filigree**: a brooch of enamel, gold wire and pearls that is always rebuilding itself | it wraps into a ball and the lace pours over it from pole to pole |
| **Silk**: ribbons woven from single glowing threads with stones sewn along them | a ring of silk pours through its own middle |

## Changing scenes

Move the mouse. A strip appears along the bottom: the arrows step through the scenes, **All scenes** opens a picture of each of the 56, the **lock** keeps you on the scene you are in, and **Cinematic** hands the camera to a director. Leave the mouse alone and everything goes away again.

**Settings**, at the top, has the materials, grains, motion, light, camera, screens and sound.

| Key | Does |
|---|---|
| Space, left and right arrows | next scene, step through them in order |
| H | all scenes |
| C | cinematic, on or off |
| N | second screen, on or off |
| T | straight down, exactly square |
| V | next view: top down, three-quarter, front, low, close up, among the grains |
| Drag, right drag, scroll | look around, slide sideways, zoom to the mouse |
| W A S D, E and Q | fly, up and down (Shift is faster) |
| B | set off the big moment yourself |
| R | surprise me with new materials and colours |
| L (or M) | lock this scene, or let them change by themselves |
| P | save a picture into `Pictures` |
| F, Esc | full screen, leave full screen |

To stay in one place but still see its colour versions, open All scenes and choose from **Versions of this one**.

## Silence

Nothing moves on its own any more: what you see moving is the sound.

- **When the music stops**, the last beats echo through the scene, each softer and slower than the one before, and it settles over about eight seconds. If the music comes back during that, it swells straight back up.
- **In silence** it rests, dim and slow, and Cinematic holds its last shot until there is something to hear.
- **The first beat after a proper silence** wakes the whole place in one wave of light.

To keep the full light in silence, switch off Settings, Sound, **Rest in silence**. Faint hiss or hum from the sound card no longer counts as music.

## Cinematic

Each place has its own list of film shots: slow cranes, orbits, passes close to the grains, and wide shots saved for the big moments. Shots melt into each other and change on the music. Drag or scroll at any time to take the camera; C gives it back.

## Two screens

Choose **Second screen** at the top, or press N. It is one live world seen by two cameras, not a copy:

- **A second view**: one screen shows the whole place while the other goes in close, and they swap as the music moves.
- **One wide picture**: a single picture across both screens, lined up by their real sizes.

Pick between them in Settings, Screens. Double-click the second screen, or press Esc on it, to close it.

## What is real and what is exaggerated

**Real**
- Round plate patterns are the exact solutions for a free-edged circular plate. The solver matches the published frequencies to within 0.4%.
- Square plate patterns use the beam-shape method Walther Ritz published in 1909 for Chladni's plates.
- Each pattern has its own pitch, and the music's spectrum decides which ones ring. Higher, busier sound gives finer patterns.
- Coarse grains are thrown off the moving parts and settle on the still lines. Fine powder does the opposite and is carried to the moving parts by air currents, as Michael Faraday found in 1831.
- Liquid patterns use the 4, 6, 8, 10 and 12-fold symmetries associated with shaken liquids, and hits send real simulated ripples across the surface.

**Exaggerated**
- The swing is slowed down and enlarged. A real plate moves thousands of times a second by less than a hair's width.
- Gravity is gentler, grains sparkle more, and they find the pattern in about a second.
- The sphere and the floating lattice extend the same mathematics to shapes you could not build on a bench.
- The worlds are invented. The black hole bends light with a simplified form of the real equation, and the gears have the right numbers of teeth to turn together. The rest is there because it looks good.

## Licence

[MIT](LICENSE). Made in December 2026 with Claude and GPT Astra. The Windows download includes Electron and Chromium, whose licences are in its `runtime` folder.

## Sources

- Baker and others, Chladni plate patterns: https://pmc.ncbi.nlm.nih.gov/articles/PMC10969725/
- Physics (APS), sand that gathers on the moving parts: https://physics.aps.org/articles/v12/54
- Zhang and Vinals, patterns in shaken liquids: https://ar5iv.arxiv.org/html/patt-sol/9603005
