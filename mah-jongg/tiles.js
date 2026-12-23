/* Tile, avatar and icon artwork, all SVG so it stays sharp at any size. */
(function () {
  const RED = '#b0101c', GRN = '#0a6630', BLU = '#1238a0', INK = '#17171c', COL = [RED, GRN, BLU];
  const cjk = 'font-family="\'Noto Serif CJK SC\',\'Microsoft YaHei\',\'PingFang SC\',\'Songti SC\',SimSun,serif"';
  const txt = (s, x, y, size, fill, more) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-weight="700" ${more || ''}>${s}</text>`;
  const sticks = (x, y, h) => `<g transform="translate(${x} ${y})"><rect x="-3.4" y="${-h / 2}" width="6.8" height="${h}" rx="3" fill="#0f8a43"/><path d="M-4.4 ${-h / 2 + 1.4}h8.8M-4.4 0h8.8M-4.4 ${h / 2 - 1.4}h8.8" stroke="#07451f" stroke-width="2.4" stroke-linecap="round"/><path d="M-1 ${-h / 2 + 4}v${h / 2 - 7}M-1 3v${h / 2 - 7}" stroke="#7fd9a0" stroke-width="1.4"/></g>`;
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * .62}" fill="#fffdf2"/><circle cx="${x}" cy="${y}" r="${r * .34}" fill="${c}"/>`;
  const SPOT = { 1: [[30, 45]], 2: [[30, 30], [30, 60]], 3: [[17, 28], [30, 45], [43, 62]], 4: [[19, 32], [41, 32], [19, 60], [41, 60]], 5: [[17, 29], [43, 29], [30, 46], [17, 63], [43, 63]], 6: [[19, 27], [41, 27], [19, 46], [41, 46], [19, 65], [41, 65]], 7: [[16, 25], [30, 30], [44, 35], [19, 49], [41, 49], [19, 66], [41, 66]], 8: [[19, 22], [41, 22], [19, 37], [41, 37], [19, 52], [41, 52], [19, 67], [41, 67]], 9: [[14, 28], [30, 28], [46, 28], [14, 47], [30, 47], [46, 47], [14, 66], [30, 66], [46, 66]] };
  const flower = (cx, cy, s) => `<g transform="translate(${cx} ${cy}) scale(${s})"><path d="M0 8C2 22-2 28 3 36" stroke="#0a6630" stroke-width="3.4" fill="none"/><path d="M1 24c8-9 15-6 16-3-4 7-11 7-16 3z" fill="#0f8a43"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-11" rx="8" ry="10.5" fill="#d81e63" stroke="#8e0d3d" stroke-width="1.6" transform="rotate(${a})"/>`).join('')}<circle r="6" fill="#ffc526" stroke="#a86a00" stroke-width="1.6"/></g>`;
  const joker = `<path d="M13 41C6 34 5 20 11 13c5 3 8 7 10 12 1-8 4-14 9-18 5 4 8 10 9 18 2-5 5-9 10-12 6 7 5 21-2 28z" fill="#6b1fa8"/><path d="M30 7c5 4 8 10 9 18l-3 16H24l-3-16c1-8 4-14 9-18z" fill="#e2a400"/><path d="M12 41h36v6H12z" fill="#b0101c"/><circle cx="11" cy="13" r="4" fill="#b0101c"/><circle cx="49" cy="13" r="4" fill="#b0101c"/><circle cx="30" cy="7" r="4" fill="#b0101c"/>`;

  function face(k, classic) {
    if (k < 27) {
      const n = k % 9 + 1, s = k / 9 | 0, c = COL[s];
      if (!classic) return txt(n, 30, 47, 52, c) + (s === 0 ? txt('萬', 30, 71, 21, c, cjk) : s === 1 ? [18, 30, 42].map(x => sticks(x, 63, 17)).join('') : dot(30, 63, 9.5, c));
      const tag = txt(n, 9.5, 17, 16, INK);
      if (s === 0) return tag + txt('一二三四五六七八九'[n - 1], 31, 38, 27, BLU, cjk) + txt('萬', 31, 69, 29, c, cjk);
      if (s === 1) return tag + (n === 1 ? '<path d="M20 60c-6-14 2-30 14-30 3-9 13-8 13 0l6 3-7 3c1 12-5 20-13 22l-2 10h-4l1-10z" fill="#0f8a43"/><path d="M22 57c2-9 9-14 18-14-2 9-9 14-18 14z" fill="#b0101c"/><circle cx="42" cy="29" r="2" fill="#fff"/>' : SPOT[n].map(([x, y]) => sticks(x + (n > 2 ? 2 : 0), y + 1, n > 5 ? 14 : 19)).join(''));
      return tag + (n === 1 ? dot(31, 46, 19, c) : SPOT[n].map(([x, y], i) => dot(x + 1, y + 1, n > 5 ? 6.6 : 8.6, [BLU, GRN, RED][n > 5 ? (y < 40 ? 0 : 2) : i % 3])).join(''));
    }
    if (k < 31) return txt('NEWS'[k - 27], 30, 45, 46, INK) + txt('北東西南'[k - 27], 30, 71, 22, '#44444c', cjk);
    if (k === 31) return txt('中', 30, 47, 42, RED, cjk) + txt('RED', 30, 70, 18, RED);
    if (k === 32) return txt('發', 30, 47, 42, GRN, cjk) + txt('GRN', 30, 70, 18, GRN);
    if (k === 33) return `<rect x="13" y="11" width="34" height="39" rx="3" fill="none" stroke="${BLU}" stroke-width="5"/><path d="M20 18h20v25H20z" fill="none" stroke="${BLU}" stroke-width="1.6"/>` + txt('SOAP', 30, 69, 16, BLU);
    if (k === 34) return flower(30, 24, 1) + txt('F', 48, 69, 20, '#8e0d3d');
    return joker + txt('JOKER', 30, 67, 14.5, '#6b1fa8');
  }
  const FONT = "'Atkinson Hyperlegible',Verdana,sans-serif";
  function sprite(classic) {
    let s = `<defs><linearGradient id="gi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffef8"/><stop offset="1" stop-color="#f3ead0"/></linearGradient><linearGradient id="gb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17916a"/><stop offset="1" stop-color="#0a5f45"/></linearGradient></defs>`;
    for (let k = 0; k < 36; k++) s += `<symbol id="k${k}" viewBox="0 0 60 84"><rect x=".5" y="4" width="59" height="79.5" rx="7" fill="#0b6a4c"/><rect x=".5" y="2" width="59" height="78" rx="7" fill="#cdbf95"/><rect x=".5" y=".5" width="59" height="76" rx="7" fill="url(#gi)" stroke="#8d8464"/><g font-family="${FONT}">${face(k, classic)}</g></symbol>`;
    s += `<symbol id="back" viewBox="0 0 60 84"><rect x=".5" y="4" width="59" height="79.5" rx="7" fill="#d9cda6"/><rect x=".5" y=".5" width="59" height="77" rx="7" fill="url(#gb)" stroke="#063b2a"/><path d="M30 18l14 21-14 21-14-21z" fill="none" stroke="#7cd3b4" stroke-width="2.5"/><path d="M30 29l7 10-7 10-7-10z" fill="#7cd3b4"/></symbol>`;
    return s;
  }
  const tile = (k, cls) => `<svg class="t ${cls || ''}" viewBox="0 0 60 84" aria-hidden="true"><use href="#${k < 0 ? 'back' : 'k' + k}"/></svg>`;

  const pic = (bg, d) => `<svg class="av" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="${bg}"/>${d}</svg>`;
  const AV = [
    ['Teacup', pic('#7fc4e8', '<ellipse cx="19" cy="32" rx="15" ry="3.5" fill="#39799b"/><path d="M7 16h24c0 10-4 15-12 15S7 26 7 16z" fill="#fff"/><path d="M31 18c6-1 6 8-2 8" fill="none" stroke="#fff" stroke-width="3"/><ellipse cx="19" cy="16" rx="12" ry="3" fill="#9c5a1c"/><path d="M13 11c-2-3 2-4 0-7M20 11c-2-3 2-4 0-7" stroke="#fff" stroke-width="2" fill="none"/>')],
    ['Cat', pic('#f3b04b', '<path d="M8 6l8 6h8l8-6v18c0 8-6 11-12 11S8 32 8 24z" fill="#3a3a44"/><circle cx="15" cy="21" r="3" fill="#b8f26a"/><circle cx="25" cy="21" r="3" fill="#b8f26a"/><path d="M15 19v4M25 19v4" stroke="#111" stroke-width="1.6"/><path d="M18 27h4l-2 2z" fill="#ff9db0"/><path d="M5 26l8 1M5 31l8-2M35 26l-8 1M35 31l-8-2" stroke="#fff" stroke-width="1.2"/>')],
    ['Rose', pic('#f7d3dd', '<path d="M20 22v16" stroke="#0a6630" stroke-width="3"/><path d="M20 32c7-6 11-3 12 0-4 4-9 3-12 0z" fill="#0f8a43"/><circle cx="20" cy="15" r="11" fill="#c4123f"/><path d="M12 12c4-6 13-6 16 0-2 8-12 8-13 2 1-4 8-4 9 0" fill="none" stroke="#ffb0c4" stroke-width="2"/>')],
    ['Sun', pic('#2273b8', '<g stroke="#ffd23c" stroke-width="3.4" stroke-linecap="round"><path d="M20 4v4M20 32v4M4 20h4M32 20h4M9 9l3 3M28 28l3 3M31 9l-3 3M12 28l-3 3"/></g><circle cx="20" cy="20" r="9" fill="#ffd23c"/><circle cx="17" cy="19" r="1.4"/><circle cx="23" cy="19" r="1.4"/><path d="M16 23c2 3 6 3 8 0" stroke="#000" fill="none" stroke-width="1.5"/>')],
    ['Fish', pic('#0c7f86', '<path d="M5 20c7-10 18-10 24 0l7-6v13l-7-6c-6 9-17 9-24-1z" fill="#ff8a1e"/><path d="M17 13c3 4 3 10 0 14" stroke="#fff" stroke-width="3" fill="none"/><circle cx="11" cy="18" r="1.8"/>')],
    ['Bird', pic('#cfe9b4', '<path d="M8 26c0-9 6-15 13-15 1-5 9-5 9 1l5 2-5 2c0 11-8 16-16 15l-7 4z" fill="#c4202b"/><path d="M14 25c2-6 7-8 12-7-1 6-6 9-12 7z" fill="#7d0f18"/><circle cx="26" cy="13" r="1.5"/><path d="M17 31v5M22 30v6" stroke="#333" stroke-width="1.8"/>')],
    ['Sailboat', pic('#bfe3f7', '<path d="M0 30h40v10H0z" fill="#1767a6"/><path d="M19 5v21H7z" fill="#fff" stroke="#8aa"/><path d="M21 9v17h12z" fill="#d1232b"/><path d="M5 27h31l-5 7H10z" fill="#7a4317"/>')],
    ['Dragon', pic('#5b2a86', '<path d="M7 33c-3-13 6-24 18-23l2-5 3 6c5 3 5 9 2 12l-10 2c5 3 6 6 5 10z" fill="#2fb866"/><path d="M12 14L7 9M9 20l-6-3M8 27H2" stroke="#ffc526" stroke-width="3"/><circle cx="25" cy="15" r="2" fill="#fff"/><path d="M33 20l5 3-5 2" fill="#ff8a1e"/>')]
  ];
  const PC = pic('#0a7c7c', '<path d="M7 6h26v20H7z" fill="#d8d3bf" stroke="#6d6954"/><path d="M10 9h20v13H10z" fill="#10204f"/><path d="M14 14h2v2h-2zM24 14h2v2h-2zM15 18h10" stroke="#6df58d" fill="#6df58d" stroke-width="1.6"/><path d="M15 26h10v3H15z" fill="#a9a48d"/><path d="M4 29h32v6H4z" fill="#d8d3bf" stroke="#6d6954"/><path d="M8 32h16" stroke="#6d6954" stroke-width="1.6" stroke-dasharray="2 1"/>');
  const ico = d => `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
  const tl = (x, y, r, d) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="0" y="1.6" width="12" height="17" rx="1.6" fill="#0b6a4c"/><rect width="12" height="17" rx="1.6" fill="#fffdf2" stroke="#4d4a3a" stroke-width=".8"/>${d}</g>`;
  const ICON = {
    game: ico(tl(3, 9, -12, '<circle cx="6" cy="8.500" r="3.500" fill="#1238a0"/><circle cx="6" cy="8.500" r="1.400" fill="#fff"/>') + tl(15, 6, 10, '<path d="M6 3v11M3 3h6M3 14h6" stroke="#b0101c" stroke-width="2"/>')),
    card: ico('<path d="M4 3h20l4 4v22H4z" fill="#fff" stroke="#222"/><path d="M8 9h7M8 14h12M8 19h9M8 24h13" stroke="#1238a0" stroke-width="2"/><path d="M17 9h7M22 14h2M19 19h5" stroke="#b0101c" stroke-width="2"/>'),
    help: ico('<path d="M5 3h18v25H5z" fill="#ffd23c" stroke="#5e4700"/><path d="M8 3v25" stroke="#a87f00" stroke-width="2"/><path d="M12 11c0-6 8-5 8 0 0 3-4 3-4 6M16 21v2" stroke="#1a1a7a" stroke-width="2.600" fill="none"/>'),
    view: ico('<path d="M3 4h26v19H3z" fill="#c9c5b4" stroke="#333"/><path d="M6 7h20v13H6z" fill="#008080"/><path d="M12 23h8v3h-8zM8 26h16v3H8z" fill="#c9c5b4" stroke="#333"/><path d="M9 10h7v4H9z" fill="#fff"/><path d="M18 12l5 5" stroke="#ffd23c" stroke-width="2.500"/>'),
    off: ico('<path d="M6 3h14v26H6z" fill="#a8601f" stroke="#3f2106"/><circle cx="17" cy="16" r="1.500" fill="#ffd23c"/><path d="M22 16h8M27 12l4 4-4 4" stroke="#b0101c" stroke-width="2.600" fill="none"/>'),
    people: ico('<circle cx="11" cy="10" r="5" fill="#f0c090" stroke="#5a3a1a"/><path d="M2 27c0-13 18-13 18 0z" fill="#1238a0"/><circle cx="22" cy="12" r="4.500" fill="#b97a4a" stroke="#5a3a1a"/><path d="M14 28c0-12 16-12 16 0z" fill="#b0101c"/>')
  };
  window.ART = { face, sprite, tile, AV, PC, ICON, avatar: s => s.bot || !(s.av >= 0) ? PC : (AV[s.av] || AV[0])[1] };
})();
