# From here to a submitted entry

Deadline: 15 January 2027, 23:59 Pacific Time. That is 16 January, 08:59 in Denmark.

Done on 26 December 2026: the app is live at https://knitterance.amplify.app (region eu-north-1, production).

1. Make the GitHub repository public. The rules require an open-source licence, and `LICENSE` is MIT.
2. Upload the video publicly, with the title and description in `docs/video.md`.
3. Replace `VIDEO_LINK` in `docs/article.md`.
4. Publish `docs/article.md` on AWS Builder Center with the tag `#personal-expression`, and submit.

## Keep it reachable until the winners are named

The app must be live while it is judged, 16 January to 12 February 2027. Winners are named in the week of 22 February. On the Basic plan the backend is paused after 7 days without use, so `.github/workflows/live.yml` opens a shared piece every morning (`tools/check-live.sh`). GitHub emails the owner if it fails. Then `aws amplifygen3 app get --app knitterance` tells whether the backend is `PAUSED`, and `aws amplifygen3 backend resume` wakes it. GitHub stops scheduled jobs in a public repository after 60 days without a commit, so push something in early February.
