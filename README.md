# Trip planner

Plan trips on a map, day by day, with the people you travel with.

## Run it

You need Node 24 and Docker.

```
npm install
npx supabase start
npm run dev
```

Before the last step, copy `.env.example` to `.env.local` and fill in the address and the publishable key that `npx supabase status` shows.

## Check it

`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db` and `npm run test:e2e`.

## Put it online

The online app has its own settings in `.env.online`, with the same names as `.env.local`. `npm run build:online` writes it to `dist-online`, away from the build the tests use, and `npx wrangler deploy` sends that to Cloudflare, together with `server/`, which opens short Google Maps links. Database changes go separately: `npx supabase db push --remote`.

`npm run backup` saves the online trips, accounts and ticket files in `backups`, which stays out of git. Docker must be open. Take one before every database change.

`npm run feedback` shows what people wrote with Send feedback. To read it in the app, add your account once to `private.app_owners`, as the start of `supabase/migrations/20270101090000_read_feedback.sql` shows. `npm run new-password -- their@email` makes a link with which that person chooses a new password. It works once, for one hour. Both need the Supabase tool to be signed in.

## Contact

Questions and problems: [open an issue](https://github.com/tasosbeast/trip-planner/issues).

## Licence

[MIT](LICENSE). Data from others is listed in [NOTICE.md](NOTICE.md).
