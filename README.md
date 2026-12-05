# Haven 2027

Haven 2027 is a theme for the LuCI web interface on OpenWRT. It has a left menu column, a top bar with a treeline picture that drifts slowly, a navy dark palette by default, a light palette, and a switch in the top bar for Dark, Light or Auto (Auto follows the device setting), and a clear focus outline on the control you are working in.

It depends only on `luci-base`. It is derived from the Bootstrap theme and has no other requirements.

## What it needs

LuCI with ucode templates (`.ut` files), which is what current OpenWRT releases ship. It works on OpenWRT 23.05 and newer: tested on 23.05.6, 24.10.8 and 25.12.6 (x86-64). Releases 22.03 and older use Lua templates and cannot load it.

## Install from a package file

Download the package file from the [Releases page](https://github.com/mndavew3/luci-theme-haven2027/releases/latest): the `.apk` file for OpenWRT 25.12, the `.ipk` file for 24.10 and 23.05.

Copy the package file to the router, then on OpenWRT 25.12:

    apk add --allow-untrusted luci-theme-haven2027-*.apk

On OpenWRT 24.10 and 23.05:

    opkg install luci-theme-haven2027_*_all.ipk

The theme switches itself on; reload the page in the browser. To remove it and get the stock look back, run `apk del luci-theme-haven2027` or `opkg remove luci-theme-haven2027`.

## Install by hand on plain OpenWRT

Copy these three paths from this package to the router (for example with `scp -r`):

| From this package | To the router |
|---|---|
| `htdocs/luci-static/haven2027/` | `/www/luci-static/haven2027/` |
| `htdocs/luci-static/resources/menu-haven2027.js` | `/www/luci-static/resources/menu-haven2027.js` |
| `ucode/template/themes/haven2027/` | `/usr/share/ucode/luci/template/themes/haven2027/` |

Then register and select the theme:

    uci set luci.themes.Haven2027=/luci-static/haven2027
    uci set luci.main.mediaurlbase=/luci-static/haven2027
    uci commit luci
    rm -f /tmp/luci-indexcache* ; rm -rf /tmp/luci-modulecache

Reload the page in the browser. When the package is built into an image or installed as an `.ipk`, the file `root/etc/uci-defaults/30_luci-theme-haven2027` makes the same settings on first boot.

## Switch back to Bootstrap

    uci set luci.main.mediaurlbase=/luci-static/bootstrap
    uci commit luci

You can also choose the theme under System > System > Language and Style.

## Motion

All transitions and animations are at the end of `cascade.css`, in one section that reads its durations from custom properties on `:root` (`--h27-fast`, `--h27-base`, `--h27-medium`, `--h27-slow`). A `prefers-reduced-motion` block at the very end turns all of it off.

## Wallpaper

You can show your own picture instead of the treeline. Open System > Theme wallpaper, choose one picture for the light look and one for the dark look (if you choose only one, it is used for both), tick where it shows (the top bar, the sign-in page, the whole page background), set how strong it is, and press Save. "Use the built-in treeline" brings the original look back and keeps your pictures.

Pictures must be PNG, JPEG or WebP, at most 1 MB each. They are stored in `/www/luci-static/haven2027/user/` and the settings in `/etc/config/haven2027`; both are kept when you upgrade the firmware. Removing the theme deletes the pictures and the settings. The strength has a top limit so that text stays easy to read over any picture.

## Credits

Written by Dave Wengert (lulhaven.com). Claude Code was one of the tools used to develop this theme. Derived from luci-theme-bootstrap. Copyright holders named in the source headers are listed in `NOTICE`.

## Licence

Apache License 2.0. See `LICENSE` and `NOTICE`.

## Screenshots

Taken on plain OpenWRT 25.12.6.

![Overview page, dark palette](screenshots/overview-dark.png)

![Overview page, light palette](screenshots/overview-light.png)

![Sign-in page](screenshots/signin-dark.png)

![Menu open on a phone-width screen](screenshots/menu-phone.png)

