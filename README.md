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

## Contact

Questions and problems: [open an issue](https://github.com/tasosbeast/trip-planner/issues).

## Licence

[MIT](LICENSE). Data from others is listed in [NOTICE.md](NOTICE.md).
