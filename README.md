# Quota Pins

See how much of each selected usage window you have used, right in the BB sidebar.

<img src="./screenshots/footer.png" alt="Claude Code and Codex weekly limits beside BB's native footer actions" width="340">

## Install

Use BB 0.52.1 or newer. Find **Quota Pins** in the community catalog, or install the tagged version from GitHub.

```sh
bb plugin install git:https://github.com/skywinder/bb-plugin-quota-pins.git@v0.1.0
```

The plugin works independently of Usage Tracker. If you use several footer extensions, check **More** for actions that do not fit.

## Choose windows

Click **Pin quotas**, check a session or weekly limit, and choose **Save**. The footer follows your selection order. Click any percentage to edit the list. Uncheck all rows and save to clear it. Tab through the buttons or scroll sideways for longer lists.

<img src="./screenshots/picker.png" alt="Quota Pins picker with provider icons and two windows saved" width="310">

These screenshots show BB with demonstration account labels and usage values.

## Data and limits

- BB supplies readings for signed-in providers on connected hosts. Provider subscriptions may cost money. No separate service, secret or plugin is required.
- Pins match host, provider, account email and reported window, including model scope when available. An ordinary Claude Code window is shared. Only a window explicitly labeled for Opus is specific to Opus.
- The picker needs an identifiable account. Ambiguous windows are omitted. A dash indicates an unavailable reading. Click **Refresh** to retry. The closed footer refreshes once per minute while visible.
- The plugin stores up to 32 selections in BB plugin storage, shared by this installation. Each stores a digest of the identity plus provider and window label. The live picker shows account metadata. Use a trusted BB instance.
- View pinned readings from a terminal with `bb quota-pins status` or `bb quota-pins status --json`.

## Develop

Use Node.js 22.18+ and the BB CLI. Run `npm ci` and `npm run check`. Then run `bb plugin install .` and `bb plugin reload quota-pins` in a development instance.

## Credits

The provider marks and parts of the footer layout are adapted from [Usage Tracker](https://github.com/MateoCerquetella/bb-plugins/tree/main/plugins/usage-tracker) by Mateo Cerquetella. See [license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
