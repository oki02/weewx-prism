# Contributing

Bug reports, translations and pull requests are welcome.

- Run `npm test` (and `npm run test:de` for UI changes) before opening a pull request – see the README
  for the requirements (Node ≥ 20, Docker, `../weewx-climate-extremes`).
- Follow the rules in [AGENTS.md](AGENTS.md): no station-specific data in the repo, every visible text
  through i18n, `/v2/` fields are only ever added, every new display gets a `data-testid` and a test.
- **New language:** copy `frontend/src/i18n/en.json` to `<lang>.json` and `skins/prism/lang/en.conf` to
  `<lang>.conf`, translate, and add an example site (like `examples/de/`) if you can.
