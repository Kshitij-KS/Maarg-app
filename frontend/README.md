# Maarg website

Next.js 15, React 19 and Tailwind 4. See the [main README](../README.md) for what Maarg does and how to run it.

| Folder | What's in it |
| --- | --- |
| `components/site/` | The public screens |
| `components/map/`, `lib/stage.ts` | The one map behind every public screen. A screen says what to show with `useScene` |
| `public/sw.js` | Keeps the site working offline |
| `middleware.ts`, `lib/csp.ts` | What each page may load. Stricter for the portal |
| `components/portal/`, `app/portal/` | The hospital portal, in English only |
| `app/hi/` | Hindi addresses for the same public screens |
| `lib/copy.ts` | Every public sentence, English beside Hindi |
| `lib/assess.ts`, `lib/care.ts` | The answer for each hospital. Must match the backend |
| `lib/places.ts` | Place and PIN code lookup |
| `public/data/`, `data/` | Copies made by `npm run data`. Don't edit them by hand |

## Rules worth keeping

- The colours and text sizes are at the top of `app/globals.css`. Use those five sizes and don't add new colours.
- Blue is you, your way there and the next thing to tap. Green, amber and slate are answers, so keep them small.
- Red means 112 and nothing else.
- Load anything from a new address? Add it to `lib/csp.ts`, or browsers will block it.
- Changed how saved files work? Raise `VERSION` in `public/sw.js`.
- Link to the portal with a plain `<a>`, so its stricter rules apply.
- Colour never carries an answer alone. The words are always beside it.
- Never add a phone number to `lib/facility-contacts.ts` unless a person has called it.
- An exact location stays in the browser tab. It must not go in an address, a request or analytics.

## Deploy

Vercel, with this folder as the root. Set `NEXT_PUBLIC_API_BASE_URL` to the backend's address. The map is MapLibre with [OpenFreeMap](https://openfreemap.org), which is free and needs no key.
