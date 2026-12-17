# Keep Awake

A GNOME Shell extension that adds a **Keep Awake** toggle to the quick
settings menu. When enabled, it holds a logind sleep inhibitor so the
computer does not suspend or idle into sleep — a built-in replacement for
caffeine-style applets and the [Stimulator](https://github.com/sigmasd/stimulator) app.

## Why

If you regularly keep your machine awake (downloads, builds, presentations,
a desktop that should never sleep), you don't want a separate app running in
the background holding an inhibitor. This puts the switch right where you
already interact with the system: the quick settings menu.

## What it does

- Adds a **Keep Awake** toggle to the quick settings menu (the panel dropdown
  with Wi‑Fi, Bluetooth, etc.).
- Toggling it on calls `org.freedesktop.login1.Manager.Inhibit` with
  `what=sleep`, `mode=delay` — exactly what Stimulator and caffeine applets do.
- Toggling it off (or disabling the extension) closes the inhibitor fd, so the
  system can sleep again.
- The inhibitor is released automatically if the shell exits.
- Optional: turn it on automatically at every login.

## Installation

### From source

```bash
git clone https://github.com/hananf11/gnome-keep-awake
cd gnome-keep-awake
mkdir -p ~/.local/share/gnome-shell/extensions/keep-awake@hananf11.github.io
cp -r extension.js prefs.js metadata.json schemas \
   ~/.local/share/gnome-shell/extensions/keep-awake@hananf11.github.io/
gnome-extensions enable keep-awake@hananf11.github.io
```

Log out and back in once if the extension does not appear immediately
(GNOME only scans the extension directory at login).

### From extensions.gnome.org

*(not published yet)*

## Preferences

Open the extension's preferences from the Extensions app or:

```bash
gnome-extensions prefs keep-awake@hananf11.github.io
```

Options:
- **Keep awake at login** — turn the inhibitor on automatically each session.

## How it works

The extension is a `SystemIndicator` with a `QuickToggle`, registered via
`Main.panel.statusArea.quickSettings.addExternalIndicator()` — the same
mechanism the built‑in Wi‑Fi, Bluetooth, and Do Not Disturb toggles use.

The toggle's checked state is bound bidirectionally to a `SleepInhibitor`
object that owns the logind inhibitor fd. The inhibitor call mirrors what
GNOME Shell's own `loginManager.js` does:

```js
proxy.call_with_unix_fd_list('Inhibit', ['sleep', who, why, 'delay'], ...)
// → steal the fd from the unix-fd list, wrap in a GioUnix.InputStream
```

Closing the stream releases the inhibitor.

## License

MIT — see [LICENSE](LICENSE).
