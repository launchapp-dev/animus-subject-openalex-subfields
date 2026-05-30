# animus-subject-openalex-subfields

OpenAlex subfields subject backend plugin for Animus.

This plugin uses the public OpenAlex Subfields API to expose third-level research taxonomy categories, their parent fields/domains, and related topics as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-openalex-subfields
```

Optional environment:

- `OPENALEX_SUBFIELD_SEARCH`: subfield search query, default `Health Informatics`
- `OPENALEX_API_URL`: API base URL, default `https://api.openalex.org`
- `OPENALEX_SUBFIELD_FILTER`: optional OpenAlex subfields filter expression
- `OPENALEX_SUBFIELD_SORT`: optional OpenAlex subfields sort expression
- `OPENALEX_SUBFIELD_LOCAL_QUERY`: local post-fetch text filter
- `OPENALEX_SUBFIELD_LIMIT`: max subfields from 1 to 100, default `25`
- `OPENALEX_MAILTO`: optional contact email sent to the OpenAlex polite pool

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
