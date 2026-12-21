# MovieFlix

MovieFlix is a website for finding something to watch across movies, TV shows and anime. It's for viewers who want to discover titles and watch the ones that are available, and for the site's owner, who manages the catalogue.

## Viewers can

- Browse movies, TV shows, anime and new releases
- Search for a title
- View title details, trailers and cast and crew
- Watch selected titles through embedded YouTube videos

No account is needed. Not every title listed can be watched.

## The admin can

At `team.movieflix.xyz` the signed-in admin gets the same dashboard as on the computer: catalogue, insights, uploads and video links. Uploading needs a CORS rule on the R2 bucket that allows PUT from that address. Visitor reports need `GA4_PROPERTY_ID` and `GA4_SERVICE_ACCOUNT_JSON` in Vercel. Set the emails and password with `node scripts/set-admin.mjs`, then redeploy.

Smaller quality copies are made on the computer with `scripts/add-qualities.mjs`.

- See catalogue figures and visitor reports
- Add or change YouTube, Google Drive and Vimeo links for movies and TV episodes
- Upload movies and episodes, with optional subtitles, to private storage and preview them
- Check how much storage is in use

Uploaded movies and episodes play on the public website, streamed from private storage with temporary links.
