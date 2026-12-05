'use strict';
'require view';
'require uci';
'require fs';
'require rpc';
'require request';
'require ui';

/*
 * Theme wallpaper: lets a signed-in admin upload one picture for the light
 * palette and one for the dark palette of luci-theme-haven2027, choose where
 * they show and how strongly, and go back to the built-in treeline.
 *
 * Pictures live in /www/luci-static/haven2027/user/ (the only place the ACL
 * lets this page write). The settings live in the uci config "haven2027",
 * section "main"; header.ut and sysauth.ut read them on the server.
 */

var DIR = '/www/luci-static/haven2027/user/',
    URLDIR = '/luci-static/haven2027/user/',
    MAX_BYTES = 1048576,
    MARGIN = 262144,
    STR_MIN = 10,
    /* Highest strength at which body text keeps a 7:1 contrast on the page
     * background, even over a pure white picture (dark palette) or a pure
     * black one (light palette), on the brightest part of the page's glow.
     * Dark palette: 20, light palette: 26; the lower one is used.
     * Same number as H27_CAP in header.ut. */
    STR_MAX = 20,
    NAME_RE = /^wallpaper-(light|dark)\.(png|jpg|webp)$/;

var callMounts = rpc.declare({
	object: 'luci',
	method: 'getMountPoints',
	expect: { result: [] }
});

/* The kind of picture, from the file's first bytes; the file name is not trusted. */
function sniff(buf) {
	var b = new Uint8Array(buf), s = '';

	if (b.length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4e && b[3] == 0x47 &&
	    b[4] == 0x0d && b[5] == 0x0a && b[6] == 0x1a && b[7] == 0x0a)
		return 'png';

	if (b.length >= 3 && b[0] == 0xff && b[1] == 0xd8 && b[2] == 0xff)
		return 'jpg';

	if (b.length >= 12) {
		for (var i = 0; i < 12; i++)
			s += String.fromCharCode(b[i]);

		if (s.substr(0, 4) == 'RIFF' && s.substr(8, 4) == 'WEBP')
			return 'webp';
	}

	return null;
}

function looksLikeSvg(buf) {
	var b = new Uint8Array(buf), s = '';

	for (var i = 0; i < b.length; i++)
		s += String.fromCharCode(b[i]);

	return /^\s*(<\?xml|<svg|<!--|<!DOCTYPE svg)/i.test(s);
}

function readHead(file, n) {
	return new Promise(function(resolve, reject) {
		var fr = new FileReader();

		fr.onload = function() { resolve(fr.result); };
		fr.onerror = function() { reject(new Error(_('The file could not be read.'))); };
		fr.readAsArrayBuffer(file.slice(0, n));
	});
}

function upload(path, file) {
	var data = new FormData();

	data.append('sessionid', rpc.getSessionID());
	data.append('filename', path);
	data.append('filemode', '0644');
	data.append('filedata', file);

	return request.post(L.env.cgi_base + '/cgi-upload', data, { timeout: 0 }).then(function(res) {
		var j = null;

		try { j = res.json(); } catch (e) {}

		if (!res.ok || !j)
			throw new Error(_('The upload was refused (%s).').format(res.status));

		if (j.failure)
			throw new Error(_('The upload was refused: %s').format(j.failure[1] || j.failure[0]));

		return j;
	});
}

function pick(a, b) {
	return (a !== undefined && a !== null) ? a : b;
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('haven2027'),
			L.resolveDefault(fs.list(DIR), []),
			L.resolveDefault(callMounts(), [])
		]);
	},

	render: function(data) {
		var self = this, files = data[1] || [], mounts = data[2] || [];

		self.files = { light: null, dark: null, all: [] };

		files.forEach(function(f) {
			var m = NAME_RE.exec(f.name);

			if (m && f.type != 'directory') {
				self.files.all.push(f.name);
				self.files[m[1]] = f;
			}
		});

		/* free space of the storage that holds the pictures: the longest mount point above DIR */
		var best = null;

		mounts.forEach(function(m) {
			if ((DIR.indexOf(m.mount == '/' ? '/' : m.mount + '/') == 0) && (!best || m.mount.length > best.mount.length))
				best = m;
		});

		self.avail = best ? best.avail : null;
		self.staged = { light: null, dark: null };
		self.removed = { light: false, dark: false };

		var sid = 'main',
		    where = uci.get('haven2027', sid, 'where'),
		    str = parseInt(uci.get('haven2027', sid, 'strength'), 10);

		if (typeof where == 'string')
			where = [ where ];

		self.where = where || [];
		self.strength = isNaN(str) ? STR_MAX : Math.max(STR_MIN, Math.min(STR_MAX, str));
		self.fit = uci.get('haven2027', sid, 'fit') == 'tile' ? 'tile' : 'cover';
		self.enabled = uci.get('haven2027', sid, 'enabled') == '1';

		self.msg = {};

		var body = E('div', { 'class': 'cbi-map', 'id': 'h27wp' }, [
			E('h2', {}, [ _('Theme wallpaper') ]),
			E('div', { 'class': 'cbi-map-descr' }, [
				_('Show your own picture in the Haven 2027 theme. Choose one picture for the light look and one for the dark look; if you choose only one, it is used for both.')
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Status') ]),
					E('div', { 'class': 'cbi-value-field', 'id': 'h27wp-status' })
				]),
				self.pictureRow('light', _('Light picture')),
				self.pictureRow('dark', _('Dark picture')),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Where it shows') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						self.placeBox('bar', _('Top bar')),
						self.placeBox('signin', _('Sign-in page')),
						self.placeBox('page', _('Whole page background'))
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title', 'for': 'h27wp-strength' }, [ _('Strength') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						E('input', {
							'type': 'range', 'id': 'h27wp-strength',
							'min': STR_MIN, 'max': STR_MAX, 'step': 1, 'value': self.strength,
							'input': function(ev) { document.getElementById('h27wp-strength-out').textContent = ev.target.value + '%'; }
						}),
						' ',
						E('output', { 'id': 'h27wp-strength-out' }, [ self.strength + '%' ]),
						E('div', { 'class': 'cbi-value-description' }, [
							_('How strongly the picture shows. The most it can be is %d%%, so that the text stays easy to read over any picture.').format(STR_MAX)
						])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title', 'for': 'h27wp-fit' }, [ _('Picture size') ]),
					E('div', { 'class': 'cbi-value-field' }, [
						E('select', { 'id': 'h27wp-fit' }, [
							E('option', { 'value': 'cover', 'selected': self.fit == 'cover' ? '' : null }, [ _('Fill the area') ]),
							E('option', { 'value': 'tile', 'selected': self.fit == 'tile' ? '' : null }, [ _('Repeat at its own size') ])
						])
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, [ _('Free space') ]),
					E('div', { 'class': 'cbi-value-field', 'id': 'h27wp-free' }, [
						self.avail === null ? _('Unknown') : '%1024.1mB'.format(self.avail)
					])
				])
			]),
			E('div', { 'class': 'cbi-page-actions' }, [
				E('button', {
					'class': 'cbi-button cbi-button-save important', 'id': 'h27wp-save',
					'click': ui.createHandlerFn(self, 'save', false)
				}, [ _('Save') ]),
				' ',
				E('button', {
					'class': 'cbi-button cbi-button-reset', 'id': 'h27wp-builtin',
					'click': ui.createHandlerFn(self, 'save', true)
				}, [ _('Use the built-in treeline') ])
			])
		]);

		self.body = body;
		self.refreshStatus();

		return body;
	},

	placeBox: function(key, label) {
		var on = this.where.indexOf(key) >= 0;

		return E('div', {}, [
			E('label', {}, [
				E('input', { 'type': 'checkbox', 'class': 'h27wp-where', 'value': key, 'checked': on ? '' : null }),
				' ', label
			])
		]);
	},

	pictureRow: function(pal, title) {
		var self = this;

		return E('div', { 'class': 'cbi-value', 'id': 'h27wp-row-' + pal }, [
			E('label', { 'class': 'cbi-value-title' }, [ title ]),
			E('div', { 'class': 'cbi-value-field' }, [
				E('div', { 'class': 'h27wp-thumb', 'id': 'h27wp-thumb-' + pal,
					'style': 'width:192px;height:108px;border:1px solid #888;display:flex;align-items:center;justify-content:center;overflow:hidden;margin-bottom:.5em' }),
				E('input', {
					'type': 'file', 'id': 'h27wp-file-' + pal, 'style': 'display:none',
					'accept': 'image/png,image/jpeg,image/webp',
					'change': function(ev) { self.choose(pal, ev.target); }
				}),
				E('button', {
					'class': 'cbi-button cbi-button-action', 'id': 'h27wp-choose-' + pal,
					'click': function() { document.getElementById('h27wp-file-' + pal).click(); }
				}, [ _('Choose picture…') ]),
				' ',
				E('button', {
					'class': 'cbi-button cbi-button-remove', 'id': 'h27wp-remove-' + pal,
					'click': function() { self.clear(pal); }
				}, [ _('Remove') ]),
				E('div', { 'class': 'cbi-value-description', 'id': 'h27wp-note-' + pal }, [
					_('PNG, JPEG or WebP, at most 1 MB.')
				]),
				E('div', { 'id': 'h27wp-err-' + pal, 'style': 'color:#c00;font-weight:bold' })
			])
		]);
	},

	setError: function(pal, text) {
		var el = document.getElementById('h27wp-err-' + pal);

		/* readable on both palettes */
		el.style.color = document.documentElement.getAttribute('data-darkmode') == 'true' ? '#ff9a92' : '#b00020';
		el.textContent = text || '';
	},

	stagedBytes: function() {
		var n = 0, s = this.staged;

		[ 'light', 'dark' ].forEach(function(p) { if (s[p]) n += s[p].file.size; });

		return n;
	},

	choose: function(pal, input) {
		var self = this, file = input.files && input.files[0];

		self.setError(pal, '');

		if (!file)
			return;

		if (file.size > MAX_BYTES) {
			input.value = '';
			self.setError(pal, _('This file is %1024.1mB. The largest picture allowed is 1 MB, so it was not used.').format(file.size));
			return;
		}

		return readHead(file, 512).then(function(buf) {
			var ext = sniff(buf);

			if (!ext) {
				input.value = '';
				self.setError(pal, looksLikeSvg(buf)
					? _('SVG pictures are not accepted. Use a PNG, JPEG or WebP picture.')
					: _('This is not a PNG, JPEG or WebP picture, so it was not used.'));
				return;
			}

			var total = self.stagedBytes() - (self.staged[pal] ? self.staged[pal].file.size : 0) + file.size;

			if (self.avail !== null && total > self.avail - MARGIN) {
				input.value = '';
				self.setError(pal, _('There is not enough free space on the router for this picture (%1024.1mB free; some must stay unused).').format(self.avail));
				return;
			}

			if (self.staged[pal])
				URL.revokeObjectURL(self.staged[pal].url);

			self.staged[pal] = { file: file, ext: ext, url: URL.createObjectURL(file) };
			self.removed[pal] = false;
			self.refreshStatus();
		});
	},

	clear: function(pal) {
		if (this.staged[pal]) {
			URL.revokeObjectURL(this.staged[pal].url);
			this.staged[pal] = null;
			document.getElementById('h27wp-file-' + pal).value = '';
		}

		this.removed[pal] = true;
		this.setError(pal, '');
		this.refreshStatus();
	},

	/* the picture each palette will have after Save: { name, url } or null */
	futureOf: function(pal) {
		if (this.staged[pal])
			return { name: _('new picture'), url: this.staged[pal].url, staged: true };

		if (this.files[pal] && !this.removed[pal])
			return { name: this.files[pal].name, url: URLDIR + this.files[pal].name + '?v=' + (this.files[pal].mtime || 0) };

		return null;
	},

	refreshStatus: function() {
		var self = this, any = false;

		/* render() calls this before the page is in the document, so look inside our own tree */
		var byId = function(id) { return self.body.querySelector('#' + id); };

		[ 'light', 'dark' ].forEach(function(pal) {
			var f = self.futureOf(pal), th = byId('h27wp-thumb-' + pal);

			if (f)
				any = true;

			th.textContent = '';

			if (f)
				th.appendChild(E('img', { 'src': f.url, 'alt': '', 'style': 'max-width:100%;max-height:100%;object-fit:cover;width:100%;height:100%' }));
			else
				th.appendChild(E('em', {}, [ _('No picture') ]));

			byId('h27wp-remove-' + pal).disabled = !f;
			byId('h27wp-note-' + pal).textContent = (f && f.staged)
				? _('New picture chosen. It is stored when you press Save.')
				: _('PNG, JPEG or WebP, at most 1 MB.');
		});

		var st = byId('h27wp-status');

		if (st)
			st.textContent = self.enabled
				? _('Your picture is showing.')
				: _('The built-in treeline is showing.');

		self.anyPicture = any;
	},

	save: function(builtin) {
		var self = this, ops = Promise.resolve(), pals = [ 'light', 'dark' ],
		    names = { light: '', dark: '' };

		var where = Array.prototype.map.call(
			document.querySelectorAll('.h27wp-where'),
			function(c) { return c.checked ? c.value : null; }
		).filter(function(v) { return v; });

		var strength = Math.max(STR_MIN, Math.min(STR_MAX, parseInt(document.getElementById('h27wp-strength').value, 10) || STR_MAX)),
		    fit = document.getElementById('h27wp-fit').value == 'tile' ? 'tile' : 'cover';

		if (!builtin && self.anyPicture && !where.length) {
			ui.addNotification(null, E('p', _('Tick at least one place where the picture should show.')), 'warning');
			return;
		}

		ui.showModal(_('Saving…'), [ E('p', { 'class': 'spinning' }, [ _('Saving the wallpaper settings…') ]) ]);

		pals.forEach(function(pal) {
			ops = ops.then(function() {
				var st = self.staged[pal], old = self.files[pal];

				if (builtin) {
					/* the files stay; only the switch changes */
					names[pal] = old ? old.name : '';
					return;
				}

				if (st) {
					var name = 'wallpaper-' + pal + '.' + st.ext;

					return upload(DIR + name, st.file).then(function() {
						names[pal] = name;

						/* leave only one file for this palette */
						return Promise.all(self.files.all.filter(function(n) {
							return n.indexOf('wallpaper-' + pal + '.') == 0 && n != name;
						}).map(function(n) { return fs.remove(DIR + n); }));
					});
				}

				if (self.removed[pal]) {
					return Promise.all(self.files.all.filter(function(n) {
						return n.indexOf('wallpaper-' + pal + '.') == 0;
					}).map(function(n) { return fs.remove(DIR + n); }));
				}

				names[pal] = old ? old.name : '';
			});
		});

		return ops.then(function() {
			var sid = 'main';

			if (!uci.get('haven2027', sid))
				uci.add('haven2027', 'wallpaper', sid);

			uci.set('haven2027', sid, 'enabled', (!builtin && (names.light || names.dark)) ? '1' : '0');

			pals.forEach(function(pal) {
				if (names[pal])
					uci.set('haven2027', sid, pal, names[pal]);
				else
					uci.unset('haven2027', sid, pal);
			});

			if (!builtin) {
				if (where.length)
					uci.set('haven2027', sid, 'where', where);
				else
					uci.unset('haven2027', sid, 'where');

				uci.set('haven2027', sid, 'strength', String(strength));
				uci.set('haven2027', sid, 'fit', fit);
			}

			return uci.save();
		}).then(function() {
			return uci.apply();
		}).then(function() {
			/* uci.apply confirms the change about a second later; reload once it is settled */
			return new Promise(function(resolve) { window.setTimeout(resolve, 3000); });
		}).then(function() {
			window.location.reload();
		}).catch(function(e) {
			ui.hideModal();
			ui.addNotification(null, E('p', _('The wallpaper could not be saved: %s').format(e && e.message ? e.message : e)), 'danger');
		});
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
