# From here to a submitted entry

Deadline: 15 January 2027, 23:59 Pacific Time. That is 16 January, 08:59 in Denmark.

1. `aws login`, then `aws amplifygen3 deploy`. Try the preview: save a piece, share it, open the link signed out, read the example picture.
2. `aws amplifygen3 deploy -e production`. Note the address.
3. Replace `LIVE_APP_LINK`, `REPOSITORY_LINK` and `VIDEO_LINK` in `docs/article.md` and `docs/video.md`: `grep -rn "_LINK" docs README.md`.
4. Make the GitHub repository public. The rules require an open-source licence, and `LICENSE` is MIT.
5. Upload the video publicly, with the title and description in `docs/video.md`.
6. Publish `docs/article.md` on AWS Builder Center with the tag `#personal-expression`, and submit.

## Keep it reachable until the winners are named

The app must be live while it is judged, 16 January to 12 February 2027. Winners are named in the week of 22 February. On the Basic plan the backend is paused after 7 days without use, so until then, at least every six days:

1. Open a shared piece on the live site. It must show its name.
2. `aws amplifygen3 app get --app Knitterance` must say `READY`. If it says `PAUSED`: `aws amplifygen3 backend resume`.
