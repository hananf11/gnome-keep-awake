/*
 * Keep Awake — preferences
 *
 * SPDX-License-Identifier: MIT
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class KeepAwakePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage();
        window.add(page);

        const group = new Adw.PreferencesGroup({
            title: _('Keep Awake'),
            description: _('Prevents the computer from sleeping or idling into suspend.'),
        });
        page.add(group);

        const onBootRow = new Adw.SwitchRow({
            title: _('Keep awake at login'),
            subtitle: _('Turn the sleep inhibitor on automatically each time you log in.'),
        });
        group.add(onBootRow);
        settings.bind('inhibit-on-boot', onBootRow, 'active',
            Gio.SettingsBindFlags.DEFAULT);

        const infoRow = new Adw.ActionRow({
            title: _('How it works'),
            subtitle: _('The toggle in the quick settings menu holds a logind sleep inhibitor '
                + '(the same mechanism caffeine-style applets and Stimulator use). '
                + 'When the toggle is off, or the extension is disabled, the inhibitor is '
                + 'released and the system can sleep normally.'),
        });
        group.add(infoRow);
    }
}