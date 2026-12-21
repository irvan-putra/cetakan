# Links Irvan sent

External links Irvan sent in chat that belong to this repo's subject, filed on
21 December 2026 from a sweep of 438 links he sent between 24 October and
21 December 2026. Links are kept whether or not a page here uses them: nothing is
dropped for being unused, and no use is claimed for a link that has none.

Compiled with AI; every link was fetched once on 21 December 2026.

## What a line has

One line per link, four parts in this order: the date he sent it, as `9 December 2026`; the link
in angle brackets, `<https://...>`, so the link check reads it; what it is, in a few words; and
where this repo uses it, by file, or `Not used in this repo.` when nothing does.

A complete entry line:

```text
- 9 December 2026: <https://vanipy.com/cetakan> - His cetakan template demo. Used in `README.md`, `ROADMAP.md`.
```

A link that no longer opens is written in backticks, with what happened to it, so the link check
does not chase a dead page.

`tools/check_sources.js` reads this file as part of `npm run check`, so the four parts are
enforced rather than asked for: an entry missing one fails the build with its line number and
what is missing, a file named after `Used in` that this repo does not have fails, and the same
link listed twice in two spellings fails. Prose outside a list item is not read as an entry,
which is why this section describes the shape instead of showing it as a list.

## How a link is matched to this repo

Compare canonical forms, not strings. Drop the scheme, a leading `www.`, the query string, a
trailing slash and a version suffix before deciding that a link is missing:

```text
https://www.example.com/page/?utm_source=x  ->  example.com/page
https://example.com/page/v2/                ->  example.com/page
```

The sweep that filled this file reported three links as missing that were here all along, and
each one differed only in those parts. Search the file for the distinctive part of the path
before concluding a link is not in it, and look in the repo's own files too: a link can be used
without being listed here.

## Own pages and artifacts

- 9 December 2026: <https://vanipy.com/cetakan> - His cetakan template demo. Used in `README.md`, `ROADMAP.md`.
