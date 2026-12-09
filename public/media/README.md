# Media assets

Built-in audio and image assets belong in this directory. The Service Worker
caches same-origin `/media/` requests at runtime and the production build
precaches every file present at build time.

Pronunciation no longer uses bundled recordings. The offline eSpeak NG engine and
its dictionaries are generated into `public/synth/` by `npm run build:synth`;
that folder is generated, not committed, and is cached on first use.
