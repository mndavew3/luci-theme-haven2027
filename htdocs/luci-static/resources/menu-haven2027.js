'use strict';
'require baseclass';
'require ui';

/*
 * Copyright 2026 Dave Wengert
 * Licensed to the public under the Apache License 2.0.
 *
 * The left column lists each top-level menu entry as a section that opens to
 * its pages; the section holding the current page starts open. Third-level
 * pages render as tabs above the content and the mode menu sits in the footer,
 * both as in luci-theme-bootstrap's menu-bootstrap.js.
 *
 * Anything carrying data-tip shows it in a tooltip when pointed at or focused;
 * on a touch screen a long press shows it.
 *
 * An add-on may define window.haven2027 before this script loads, to add menu
 * icons and tooltip text of its own:
 *   window.haven2027 = { icons: { <menu name>: '<svg path markup>' },
 *                       tips:  { '<menu path, e.g. admin/system>': '<text>' } };
 */

const extra = window.haven2027 || {};

const ICONS = {
	status: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
	system: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
	services: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
	network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
	vpn: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
	logout: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>'
};

function icon(name) {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('aria-hidden', 'true');
	svg.innerHTML = (extra.icons || {})[name] || ICONS[name] || '<circle cx="12" cy="12" r="4"/>';

	return svg;
}

function bindTooltips() {
	let tip = null, timer = null, shownFor = null;

	const target = (ev) => (ev.target && ev.target.closest) ? ev.target.closest('[data-tip]') : null;

	const show = (t) => {
		if (!tip)
			tip = document.body.appendChild(E('div', { 'id': 'ls-tip', 'role': 'tooltip' }));

		tip.textContent = t.getAttribute('data-tip');
		tip.classList.add('on');

		const r = t.getBoundingClientRect();
		const w = tip.offsetWidth, h = tip.offsetHeight;
		let y = r.top - h - 8;

		if (y < 8)
			y = r.bottom + 8;

		tip.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8) + 'px';
		tip.style.top = y + 'px';
		shownFor = t;
	};

	const hide = () => {
		if (tip)
			tip.classList.remove('on');

		shownFor = null;
	};

	document.addEventListener('mouseover', (ev) => {
		const t = target(ev);

		if (t && t !== shownFor)
			show(t);
		else if (!t && shownFor)
			hide();
	});

	document.addEventListener('mouseout', (ev) => {
		const t = target(ev);

		if (t && !t.contains(ev.relatedTarget))
			hide();
	});

	document.addEventListener('focusin', (ev) => {
		const t = target(ev);

		if (t)
			show(t);
	});

	document.addEventListener('focusout', hide);
	document.addEventListener('scroll', hide, true);

	document.addEventListener('touchstart', (ev) => {
		const t = target(ev);

		clearTimeout(timer);

		if (t)
			timer = setTimeout(() => show(t), 450);
	}, { passive: true });

	[ 'touchend', 'touchmove', 'touchcancel' ].forEach((name) => {
		document.addEventListener(name, () => clearTimeout(timer), { passive: true });
	});
}

return baseclass.extend({
	__init__() {
		ui.menu.load().then((tree) => this.render(tree));
		bindTooltips();
	},

	render(tree) {
		let node = tree;
		let url = '';

		this.renderModeMenu(tree);

		if (L.env.dispatchpath.length >= 3) {
			for (let i = 0; i < 3 && node; i++) {
				node = node.children[L.env.dispatchpath[i]];
				url = url + (url ? '/' : '') + L.env.dispatchpath[i];
			}

			if (node)
				this.renderTabMenu(node, url);
		}
	},

	renderMainMenu(tree, url) {
		const nav = document.querySelector('#ls-menu');
		const crumb = document.querySelector('#ls-crumb');

		ui.menu.getChildren(tree).forEach((group) => {
			const items = ui.menu.getChildren(group);
			const open = (L.env.dispatchpath[1] === group.name);
			const path = url + '/' + group.name;

			if (open)
				crumb.replaceChildren(E('b', {}, [ _(group.title) ]));

			if (!items.length) {
				nav.appendChild(E('a', {
					'class': 'ls-link ls-solo ls-item' + (open ? ' active' : ''),
					'href': L.url(url, group.name),
					'data-tip': (extra.tips || {})[path] || _(group.title)
				}, [ icon(group.name), E('span', {}, [ _(group.title) ]) ]));

				return;
			}

			const list = E('div', { 'class': 'ls-sub' });

			items.forEach((child) => {
				const active = (open && L.env.dispatchpath[2] === child.name);

				if (active)
					crumb.replaceChildren(E('span', {}, [ _(group.title) ]), E('b', {}, [ _(child.title) ]));

				list.appendChild(E('a', {
					'class': 'ls-link ls-item' + (active ? ' active' : ''),
					'href': L.url(url, group.name, child.name),
					'data-tip': (extra.tips || {})[path + '/' + child.name] || '%s › %s'.format(_(group.title), _(child.title))
				}, [ _(child.title) ]));
			});

			nav.appendChild(E('section', { 'class': 'ls-sec ls-comp' + (open ? ' open' : '') }, [
				E('button', {
					'type': 'button',
					'class': 'ls-sec-head',
					'aria-expanded': open ? 'true' : 'false',
					'data-tip': (extra.tips || {})[path] || null,
					'click': (ev) => {
						const sec = ev.currentTarget.parentNode;

						ev.currentTarget.setAttribute('aria-expanded', sec.classList.toggle('open') ? 'true' : 'false');
					}
				}, [ icon(group.name), E('span', {}, [ _(group.title) ]) ]),
				list
			]));
		});
	},

	renderTabMenu(tree, url, level) {
		const container = document.querySelector('#tabmenu');
		const ul = E('ul', { 'class': 'tabs' });
		const children = ui.menu.getChildren(tree);
		let activeNode = null;

		children.forEach((child) => {
			const isActive = (L.env.dispatchpath[3 + (level || 0)] == child.name);

			ul.appendChild(E('li', { 'class': 'tabmenu-item-%s%s'.format(child.name, isActive ? ' active' : '') }, [
				E('a', { 'href': L.url(url, child.name) }, [ _(child.title) ])
			]));

			if (isActive)
				activeNode = child;
		});

		if (ul.children.length == 0)
			return E([]);

		container.appendChild(ul);
		container.style.display = '';

		if (activeNode)
			this.renderTabMenu(activeNode, url + '/' + activeNode.name, (level || 0) + 1);

		return ul;
	},

	renderModeMenu(tree) {
		const ul = document.querySelector('#modemenu');
		const children = ui.menu.getChildren(tree);

		children.forEach((child, index) => {
			const isActive = L.env.requestpath.length
				? child.name === L.env.requestpath[0]
				: index === 0;

			ul.appendChild(E('li', { 'class': isActive ? 'active' : '' }, [
				E('a', { 'href': L.url(child.name) }, [ _(child.title) ])
			]));

			if (isActive)
				this.renderMainMenu(child, child.name);
		});

		if (ul.children.length > 1)
			ul.style.display = '';
	}
});
