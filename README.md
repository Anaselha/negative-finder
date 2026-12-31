# Negative Finder

Find the negative keywords hidden in a Google Ads search terms report.

**[Try it online](https://anaselha.github.io/negative-finder/)**

![Negative keywords to add, with their cost](screenshot.png)

## What it does

- Finds words that cost money across many searches and never converted
- Flags words that show no wish to buy, such as `jobs`, `free` or `gratuit`
- Never suggests a word if any search with it converted
- Lets you untick any suggestion, and counts each search once in the total
- Exports a list in Google Ads format: `"phrase"` and `[exact]`

## How sure is it?

A search can cost as much as a conversion and still bring none, by bad luck alone. So a word is only suggested once it has cost more than your target:

| Level | Cost without a conversion | Chance that a word on target looks this bad |
|---|---|---|
| Quick | 1 × the target | about 37% |
| Normal | 2 × the target | about 14% |
| Careful | 3 × the target | about 5% |

Conversions can arrive days after the click, so leave out the most recent days. A protected word is never excluded by itself, but a longer phrase that contains it can be suggested.

## Run it

Download the repo and open `index.html`. There is nothing to install or build, and nothing you enter leaves your browser. Your work is saved there, so a reload does not lose it. The typefaces load from the web; offline, your system font takes over.

## Develop

- `core.js` holds the logic and does not touch the page
- `app.js` is the interface, `ui.js` its shared helpers
- `npm test` runs the tests (Node 20 or later, no dependencies)

## License

MIT
