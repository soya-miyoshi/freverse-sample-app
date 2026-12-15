# 当番表 (freverse sample app)

A weekly duty roster that a galaxy's members open inside the galaxy. It shows who is on duty this week and the weeks
after, lets each member save a note about when they cannot, lets members pick who is on the roster, and posts this
week's duty to a channel.

It is plain HTML and JavaScript, served by GitHub Pages from `main`. Opened on its own it uses sample data.

`vendor/freverse-app/` is a copy of the SDK (`packages/app` in the freverse repository, built with `pnpm build`).
Replace it when the SDK changes.

To try it locally: `python3 -m http.server` here, then open http://localhost:8000.
