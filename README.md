# MovieFlix

MovieFlix is a website for finding something to watch across movies, TV shows and anime. It's for viewers who want to discover titles and watch the ones that are available, and for the site's owner, who manages the catalogue.

## Viewers can

- Browse movies, TV shows, anime and new releases
- Search for a title
- View title details, trailers and cast and crew
- Watch selected titles through embedded YouTube videos

No account is needed. Not every title listed can be watched.

## The admin can

At `team.movieflix.xyz` the admin signs in to see the title and upload counts, storage used and the list of uploaded videos. Set the emails and password with `node scripts/set-admin.mjs`, then redeploy.

The other tools run only on the owner's computer.

- See catalogue figures and visitor reports
- Add or change YouTube, Google Drive and Vimeo links for movies and TV episodes
- Upload movies and episodes, with optional subtitles, to private storage and preview them
- Check how much storage is in use

Uploaded movies and episodes play on the public website, streamed from private storage with temporary links.
