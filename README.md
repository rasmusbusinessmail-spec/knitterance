# Knitterance

**Knit what they said.** Try it at [knitterance.amplify.app](https://knitterance.amplify.app), or open [a shared piece](https://knitterance.amplify.app/#/p/394a407f-894e-472e-8d5f-da55c7c6c5df). [Watch the video](https://youtu.be/O7_igGAnsc8) (1:35).

Record up to six seconds of someone's voice and get a two-colour knitting chart. Knit it, photograph it, and the app plays the sentence back from the stitches. The photo is the only input: no recording is stored in the piece, and nothing is looked up.

![A drawn example of a finished piece](public/example-photo.jpg)

*This picture is drawn by a script, not photographed. Nobody has knitted a piece yet.*

## Run it

You need Node.js 22.12 or later.

```bash
npm install
npm test          # sound, chart and photo reading
npm run dev       # everything except accounts
```

For accounts and saved pieces you also need Docker and AWS CLI v2:

```bash
aws amplifygen3 local run     # Postgres, sign-in and the site on your machine
```

## Put it on AWS Amplify

```bash
aws login
aws amplifygen3 deploy                  # preview: hosting, database and sign-in
aws amplifygen3 deploy -e production    # when the preview works
```

`amplify.jsonc` describes the site and its backend, and the SQL in `migrations/` is applied by the deployment. No environment variables or secrets need to be set.

On the Basic plan the backend is paused after 7 days without use. Making, printing and photo reading keep working then, because they run in the browser. `aws amplifygen3 backend resume` brings accounts back. `aws amplifygen3 app get --app knitterance` shows whether it is `READY` or `PAUSED`.

## How a voice fits in wool

1. **Sound to levels.** The voice is split into 32 pitch bands, 50 times a second. A chart row is 1/50 second and a stitch is one band (`src/codec.js`).
2. **Levels to two colours.** Marking each stitch as loud or quiet throws away too much. Instead the encoder runs the decoder in its head: it flips single stitches for as long as that brings the *decoded* sound closer to the voice.
3. **Back to sound.** The decoder starts with plain hiss and lets each stitch open or close its band. Wang and colleagues showed in 2008 that listeners understand noise gated this way: Danish listeners got 97% of the words with 32 bands and 93% with 16 ([paper](https://pnlwang.github.io/papers/WKPBL.jasa08.pdf)). They used 100 steps a second. We use 50, to halve the knitting.
4. **Photo to stitches.** The chart has a frame like a Data Matrix code: two solid edges and two chequered ones. From four roughly placed corners, `src/photo.js` finds the chequered edges by their regular rhythm, counts the rows, works out which way is up, and corrects for perspective and uneven light.

## What has been measured

| Test | Result |
|---|---|
| 24 synthetic sentences, chart to sound, written down by Whisper base.en, which was told nothing about them | 109 of 161 words right (68%) |
| The example picture, photo to sound, same recogniser | "We are so proud of you today.", all correct |
| Same picture, stitches misread | 1 of 3,392 |
| 100 simulated photos of 12 charts | all read, 99 of them with under 5% of stitches wrong |

The simulated photos have corners shifted by up to 35 pixels each way, up to half the light gone in the darkest corner, camera noise, fabric that bulges by up to a quarter of a stitch, and corner marks up to one stitch off. The photos in the table were made after the reader was finished. The odd one out had 6.5% of its stitches wrong, and the app gave no warning for it.

The share of words depends a lot on the sentence: some come back whole, one came back as nothing but "you". To repeat the measurements:

```bash
for seed in 21 22 23 24; do node tools/photos.js 25 $seed; done
node tools/decode-all.js decoded && python tools/listen.py decoded sherpa-onnx-whisper-base.en
```

`tools/listen.py` says what to install first.

Not measured yet: people listening, and photos of real knitting.

Accounts, saving, the row counter, shared links and deleting were run from start to finish in a browser against the live site. Password reset was run against the local Amplify backend (`aws amplifygen3 local run`), because it needs a real inbox. A second account saw nothing that belonged to the first.

## AWS

| Part | Used for |
|---|---|
| Amplify hosting | The static site |
| Amplify Postgres and data API | Saved charts and the row counter, so you can knit from your phone and carry on from a laptop |
| Amplify sign-in | Email and password accounts |
| Row level security | You can only reach your own pieces. A shared link calls one database function that returns the one piece whose random id you hold; signed-out visitors cannot list anything |

Recordings and photos never leave the browser. Only the chart, the name, the words and the colours are saved.

### Agent Toolkit for AWS

The app was built with Claude Code and the `aws-amplify` skill from the [Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws) (plugin `aws-core` 1.5.0). The install record is in [docs/agent-toolkit.md](docs/agent-toolkit.md). The plugin is declared in `.claude/settings.json`, so opening this repository in Claude Code offers the same skill. What came from the skill: choosing Gen 3, `local init --type fullstack`, passing the backend address through Vite's `define`, a `text` owner column, one policy per operation with its grant in the same migration, and a definer function for shared links instead of a readable table.

## License

MIT, see [LICENSE](LICENSE).

## Credits

The example voice is synthetic: Piper's `en_US-ljspeech-medium`, trained on the public domain LJ Speech recordings. Half of the test sentences use `en_US-libritts_r-medium`, trained on LibriTTS-R (CC BY 4.0). The typeface is Bricolage Grotesque (SIL Open Font License).
