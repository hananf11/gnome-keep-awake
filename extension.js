/*
 * Keep Awake — a quick-settings toggle that holds a logind sleep inhibitor,
 * so the computer does not suspend or idle into sleep. A replacement for
 * caffeine-style applets and the Stimulator app.
 *
 * SPDX-License-Identifier: MIT
 */

import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {QuickToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {loadInterfaceXML} from 'resource:///org/gnome/shell/misc/fileUtils.js';

const BUS_NAME = 'org.freedesktop.login1';
const OBJECT_PATH = '/org/freedesktop/login1';

/* Use the shell's bundled logind interface XML + generated proxy wrapper,
 * exactly as the built-in power/battery status code does. */
const Login1ManagerIface = loadInterfaceXML('org.freedesktop.login1.Manager');
const Login1ManagerProxy = Gio.DBusProxy.makeProxyWrapper(Login1ManagerIface);

/* 'sleep' prevents suspend/idle-sleep (what Stimulator does). The inhibitor
 * is released automatically when the fd is closed or the shell exits. */
const INHIBIT_WHAT = 'sleep';
const INHIBIT_WHO = 'keep-awake@hananf11.github.io';
const INHIBIT_WHY = 'Keep Awake quick settings toggle';
const INHIBIT_MODE = 'delay';

const KeepAwakeToggle = GObject.registerClass(
class KeepAwakeToggle extends QuickToggle {
    _init(settings) {
        super._init({
            title: 'Keep Awake',
            iconName: 'changes-allow-symbolic',
            toggleMode: true,
        });

        /* Persist the toggle state to the setting (like the built-in Do Not
         * Disturb toggle does). The setting change then drives the inhibitor. */
        settings.bind('inhibit-sleep', this, 'checked',
            Gio.SettingsBindFlags.DEFAULT);
    }
});

/* Holds (or releases) the logind sleep inhibitor. Driven by the
 * 'inhibit-sleep' setting via the Indicator. */
const SleepInhibitor = GObject.registerClass({
    Properties: {
        'active': GObject.ParamSpec.boolean('active', null, null,
            GObject.ParamFlags.READWRITE, false),
    },
}, class SleepInhibitor extends GObject.Object {
    _init() {
        super._init();
        this._proxy = new Login1ManagerProxy(Gio.DBus.system, BUS_NAME, OBJECT_PATH);
        this._stream = null;
    }

    get active() {
        return this._stream !== null;
    }

    set active(value) {
        if (value === this.active)
            return;
        if (value)
            this._acquire();
        else
            this._release();
    }

    _acquire() {
        /* Same call the shell itself makes in loginManager.js: the inhibitor
         * fd arrives out-of-band via the unix-fd list, not in the reply.
         * Closing the stream (or the shell exiting) releases it. */
        const inVariant = new GLib.Variant('(ssss)',
            [INHIBIT_WHAT, INHIBIT_WHO, INHIBIT_WHY, INHIBIT_MODE]);
        this._proxy.call_with_unix_fd_list(
            'Inhibit', inVariant, 0, -1, null, null)
            .then(([outVariant, fdList]) => {
                const [fd] = fdList.steal_fds();
                this._stream = new GioUnix.InputStream({fd});
                this.notify('active');
            })
            .catch(e => {
                logError(e, 'Keep Awake: could not acquire sleep inhibitor');
                this._stream = null;
                this.notify('active');
            });
    }

    _release() {
        if (this._stream !== null) {
            try {
                this._stream.close(null);
            } catch (e) {
                logError(e, 'Keep Awake: error releasing inhibitor');
            }
            this._stream = null;
        }
        this.notify('active');
    }
});

const Indicator = GObject.registerClass(
class Indicator extends SystemIndicator {
    _init(settings) {
        super._init();

        this._settings = settings;
        this._inhibitor = new SleepInhibitor();

        this._indicator = this._addIndicator();
        this._indicator.icon_name = 'changes-allow-symbolic';

        const toggle = new KeepAwakeToggle(this._settings);
        toggle.bind_property('checked', this._indicator, 'visible',
            GObject.BindingFlags.SYNC_CREATE);

        this.quickSettingsItems.push(toggle);

        /* Drive the inhibitor from the setting. */
        this._settings.connectObject(
            'changed::inhibit-sleep',
            () => { this._inhibitor.active = this._settings.get_boolean('inhibit-sleep'); },
            this);

        /* Restore state from settings on enable. */
        this._inhibitor.active = settings.get_boolean('inhibit-sleep');

        if (settings.get_boolean('inhibit-on-boot'))
            this._inhibitor.active = true;
    }

    destroy() {
        /* SystemIndicator.destroy() does not destroy quickSettingsItems, and
         * the panel menu keeps them. Without this, every disable() (e.g. on
         * screen lock) leaves a stale toggle and the next enable() adds
         * another one. */
        this._settings?.disconnectObject(this);
        this.quickSettingsItems.forEach(item => item.destroy());
        this.quickSettingsItems = [];
        super.destroy();
    }
});

export default class KeepAwakeExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._indicator = new Indicator(this._settings);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        if (this._indicator) {
            /* Release the inhibitor so the system can sleep again. */
            this._indicator._inhibitor.active = false;
            this._indicator.destroy();
            this._indicator = null;
        }
        if (this._settings) {
            this._settings.run_dispose();
            this._settings = null;
        }
    }
}