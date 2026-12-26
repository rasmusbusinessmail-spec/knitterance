# Knitterance: a scarf that says it in their own voice

*Tag: #personal-expression*

You can knit someone's name into a scarf. I wanted to knit the way they say it.

Knitterance turns a spoken sentence into a two-colour knitting chart. Record up to six seconds and you get a pattern 34 stitches wide: a two-second sentence comes to about 108 rows, or 15 by 39 cm. When the piece is done, take a photo of it. The app reads the stitches and speaks the sentence.

There is no QR code and no link to a hidden recording. The sound comes from the stitches in the photo.

## The problem

Handmade gifts carry feeling, but they rarely carry words. The messages we do save sit in a phone, in a format that needs an app and an account to survive. A knitted chart needs neither. It can hang on a wall for forty years and still hold the sentence.

There is also a practical problem for knitters. A long two-colour chart is easy to lose your place in. So the app keeps count of the rows, gives each row in writing, and remembers where you stopped on every device you sign in on.

## The aha moment

My first version was simple. Split the voice into 32 pitch bands, and knit a dark stitch wherever a band is loud. It came out as mush.

What changed it was letting the encoder listen. It now decodes its own chart, compares the result with the voice, and flips one stitch at a time for as long as the sound gets closer. In the prototype, a speech recogniser that knew nothing about the sentences went from getting 52% of the words wrong to 23%, with the same number of stitches.

I also learned that the idea has solid ground under it. In 2008, Wang, Kjems, Pedersen, Boldt and Lunner played noise to twelve Danish listeners, switched on and off in 32 bands. The listeners understood 97% of the words. A stitch is a switch of exactly that kind.

## How it is built

The site is plain JavaScript on AWS Amplify. All the sound and photo work happens in the browser, so recordings and photos never leave your device. Amplify's Postgres database stores the charts and the row counter, and its sign-in handles accounts.

I built it with Claude Code and the Amplify skill from the Agent Toolkit for AWS. The skill earned its place on the database. It asks for the grant, row level security and one policy per operation in the same migration that creates the table. For shared links it steered me away from a publicly readable table. A visitor calls one function with a random id, and gets that one piece or nothing.

## A tip

If you need a computer to find something in a photo, print its own ruler into it. Knitterance's charts have two solid edges and two chequered ones, borrowed from Data Matrix codes. The chequered edges have a steady rhythm, so a Fourier transform finds them even when the corners are marked badly. My first attempts nudged the corners and hoped, and almost every test photo failed. Looking for the rhythm fixed it: 57 of 57 simulated photos were read.

## What I learned

Test the ugly version early. My first photo tests used gentle tilts and passed. Random tilts, shadows and sloppy corners broke nearly all of them, and that is what led to a better method.

I also learned to say what is not known. The photos so far are simulated, and the sentences were spoken by a synthetic voice. The decoded voice is a whisper, and some words need a second listen. That is why you can write the words down next to the piece, hidden until the listener asks.

## What it costs

Nothing to run at this size. Amplify's Basic plan is $0 a month and includes hosting, sign-in and a Postgres database. The site is static, so visits use no server time. A saved chart is under 3 kilobytes, so the included gigabyte of storage has room for hundreds of thousands of voices. On Basic, a backend nobody uses for seven days is paused until you resume it. Making and reading charts keeps working, because that part never needed a server.

## Try it

Press "Hear the stitches" on the front page. Then open "Listen to a photo", try the example picture, and hear it again from the image alone.
