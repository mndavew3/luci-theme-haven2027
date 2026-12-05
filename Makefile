#
# Copyright (C) 2026 Dave Wengert
#
# This is free software, licensed under the Apache License, Version 2.0 .
#

include $(TOPDIR)/rules.mk

LUCI_TITLE:=Haven 2027 theme
LUCI_DESCRIPTION:=A navy theme with a left menu column, a treeline top bar, \
	light and dark palettes that follow the device, and layered focus highlighting
LUCI_DEPENDS:=+luci-base

PKG_MAINTAINER:=Dave Wengert <dave@lulhaven.com>
LUCI_MAINTAINER:=$(PKG_MAINTAINER)
PKG_LICENSE:=Apache-2.0

define Package/luci-theme-haven2027/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || {
	rm -rf /www/luci-static/haven2027/user
	rm -f /etc/config/haven2027
	rmdir /www/luci-static/haven2027 /www/luci-static/resources/view/haven2027 /usr/share/ucode/luci/template/themes/haven2027 2>/dev/null
	uci -q delete luci.themes.Haven2027
	if [ "$$(uci -q get luci.main.mediaurlbase)" = /luci-static/haven2027 ]; then
		t=/luci-static/bootstrap
		[ -d /www$$t ] || t=$$(uci -q show luci.themes | cut -s -d"'" -f2 | head -n1)
		[ -z "$$t" ] || uci set luci.main.mediaurlbase="$$t"
	fi
	uci commit luci
}
endef

# Inside the luci tree (themes/luci-theme-haven2027) this line is: include ../../luci.mk
include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
