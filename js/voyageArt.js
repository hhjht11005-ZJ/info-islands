// 介面共用的向量插畫。圖案不含文字或事件，按鈕名稱由介面提供。
const marks = {
  book: '<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/>',
  quiz: '<path d="M12 2 21 7v10l-9 5-9-5V7zM8 12l3 3 5-6"/>',
  sheet: '<path d="M6 2h9l4 4v16H5V2zM9 10h6m-6 4h6m-6 4h3"/>',
  plan: '<path d="m2 5 7-2 6 2 7-2v16l-7 2-6-2-7 2zM9 3v16M15 5v16"/>',
  flag: '<path d="M5 22V3c6 4 8-3 15 1v10c-7-4-9 3-15-1"/>',
  portrait: '<circle cx="12" cy="8" r="4"/><path d="M3 21c1-9 17-9 18 0Z"/>',
  shop: '<path d="M4 12v9h16v-9M2 8l3-5h14l3 5v2q-2 4-5 0-2 4-5 0-2 4-5 0-3 4-5 0zM9 21v-6h6v6"/>',
  trophy: '<path d="M7 3h10v6c0 8-10 8-10 0zM7 5H2q0 7 6 7m9-7h5q0 7-6 7m-4 3v5m-5 1h10"/>',
  chart: '<path d="M3 21V11h4v10zm7 0V3h4v18zm7 0V7h4v14z"/>'
};
export const mark = key => `<svg class="voy-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${marks[key]}</svg>`;

const pine = (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">
  <path fill="#855335" d="M-3 0v-14h6V0z"/><path fill="#057e61" d="M-15-8 0-39 15-8z"/>
  <path fill="#22b677" d="M-12-20 0-49 12-20Z"/><path fill="#9fec64" d="M-10-29 0-54 2-29Z"/></g>`;

// 地標與大地圖對應，島上的小景共用同一個視角及水線。
const landmarks = {
  sys: `<path fill="#ffae41" d="M48 72V37h10v35m7 0V26h11v46"/>
    <path stroke="#15405a" stroke-width="6" d="M46 37h14m3-12h15"/>
    <g transform="translate(79 67)"><circle fill="#c66b25" r="21"/><circle fill="none" stroke="#ffbe32" stroke-width="9" r="21" stroke-dasharray="9 7.49"/>
    <circle r="15" fill="#14628c" stroke="#ffdc73" stroke-width="6"/><circle fill="#70fbff" r="6"/></g>
    <path stroke="#204460" stroke-width="9" d="M118 69v11m-15 1h30"/><rect x="90" y="31" width="56" height="43" rx="5" fill="#172e4b" stroke="#b7e8ff" stroke-width="4"/>
    <path fill="#4ae5ff" d="M95 36h46v30H95z"/><path fill="#abfbff" d="M95 36h41l-32 30h-9z"/><path stroke="#0a6988" fill="none" stroke-width="3" d="m108 44 6 6-6 6m10 0h10"/> `,
  citizen: `<path fill="#f3c375" d="M47 80V44h22v8h10V34h42v18h10v-8h22v36Z"/>
    <path fill="#ffefba" d="M47 80V40h14v40m18 0V34h29v46m23 0V40h14v40"/>
    <path fill="#245697" d="m41 44 17-27 17 27m48 0 17-27 19 27M73 34l27-32 27 32"/>
    <path stroke="#4c4662" stroke-width="5" d="M58 50v11m82-11v11"/><path fill="#167ab6" stroke="#ffd96d" stroke-width="4" d="m100 37 19 7v11q0 15-19 24-19-9-19-24V44Z"/><path fill="none" stroke="white" stroke-width="5" d="m89 55 8 8 14-16"/>`,
  create: `<g fill="none" stroke-width="6"><path stroke="#ff706a" d="M38 73a45 45 0 0 1 90 0"/><path stroke="#ffcd55" d="M44 73a39 39 0 0 1 78 0"/><path stroke="#62e7a8" d="M50 73a33 33 0 0 1 66 0"/><path stroke="#a98aff" d="M56 73a27 27 0 0 1 54 0"/></g>
    <path fill="#fff2cf" d="m107 78 9-42h19l9 42"/><path fill="#ef4570" d="m105 39 20-25 20 25"/>
    <g transform="translate(125 37) rotate(24)">${['#ffd34f','#68ebcf','#8276f8','#ff6e84'].map((c,i)=>`<path transform="rotate(${90*i})" fill="${c}" d="M-2 0v-32h13l-4 20Z"/>`).join('')}</g>
    <circle cx="125" cy="37" r="6" fill="#fffad2"/><rect x="51" y="60" width="43" height="26" rx="3" fill="#313457"/><circle cx="73" cy="73" r="10" fill="#239bba" stroke="#ffdd79" stroke-width="3"/>`,
  code: pine(66,75,1.18) + pine(126,69,1.2) + pine(144,79,.84) +
    '<path fill="#935328" d="M75 88V45h47v43"/><rect x="70" y="41" width="57" height="37" rx="4" fill="#064947" stroke="#ffce77" stroke-width="4"/><path stroke="#99ffc4" fill="none" stroke-width="4" d="m90 53-8 7 8 7m17-14 8 7-8 7m-6-17-5 20"/>',
  algo: `<path fill="#e37832" d="m31 80 39-58 40 58m-25 0 46-73 37 73"/><path fill="#ffb948" d="m31 80 39-58-4 58m19 0 46-73-16 73"/><path fill="#ffffe5" d="M56 43 70 22l14 21-16-5Zm55-4 20-32 15 30-14-6-9 8-4-6Z"/>
    <path d="M60 84h22V65h21V47h21V25" stroke="#704141" stroke-width="7" fill="none"/><path fill="#ff4565" d="M123 29V7l25 8Z"/>`,
  data: `<path fill="#ffd344" d="M90 70V21h16v49h-5V27h-6v43zM77 31h81v8H77z"/><path stroke="#654743" stroke-width="2" d="M141 38v14m-36-30 49 10"/><path fill="#ed7354" d="M131 52h20v16h-20z"/>
    <path fill="#fff5cc" d="m48 81 8-47h16l8 47Z"/><path fill="#ef5252" d="m54 48-2 10h24l-2-10zM49 70h30v11H49ZM47 30l17-15 17 15Z"/><path stroke="#293653" stroke-width="4" d="M49 35h30"/><path fill="#ffdf72" d="M58 30h12v9H58Z"/>
    <path stroke="#dfedfa" stroke-width="3" d="M91 77h41"/><path fill="#2b829e" d="M86 67h39v17H86Z"/>`,
  ai: `<ellipse fill="none" stroke="#6afcf6" stroke-width="5" cx="99" cy="78" rx="31" ry="7"/><path stroke="#fff" stroke-width="4" d="M99 32V13"/><circle cx="99" cy="12" r="6" fill="#ff79e3"/>
    <rect x="56" y="32" width="86" height="26" rx="7" fill="#eb67dc"/><rect x="64" y="23" width="70" height="45" rx="10" fill="#191840" stroke="#ddd5ff" stroke-width="6"/>
    <path stroke="#42fff0" stroke-width="7" d="M82 37v12m34-12v12"/><path stroke="#ff7ec2" stroke-width="4" fill="none" d="M92 52q7 8 14 0"/>`
};
const palette = {
  sys: ['#62e5d2','#087c98'], citizen: ['#ffe18e','#c3883e'], create: ['#ffbada','#bc66b7'],
  code: ['#92e772','#26945a'], algo: ['#ffc973','#c86543'], data: ['#eeb572','#935043'], ai: ['#d5acff','#7556c8']
};
export function islandArt(id) {
  const [top, edge] = palette[id] || palette.code;
  return `<svg class="voy-isle" viewBox="0 0 200 120" aria-hidden="true">
    <ellipse cx="100" cy="95" rx="95" ry="21" fill="#6cf8ff" opacity=".28"/>
    <path d="M19 80 41 65 144 63 180 78 174 97 139 111 70 111 32 100Z" fill="#ffd480"/>
    <path d="M20 80 29 93 80 107 132 107 177 92 180 78Z" fill="${edge}"/>
    <path d="M20 80 48 62 125 58 161 65 180 78 128 97 73 96Z" fill="${top}"/>
    <path fill="#244754" opacity=".23" d="m41 76 68-10 53 9-48 14-43-1Z"/>
    ${pine(43,80,.58)}${pine(160,81,.55)}${landmarks[id] || ''}
    <path stroke="#dcffff" stroke-width="2" stroke-linecap="round" d="M9 95h13m12 9h9m64 10h18m50-16h17M59 92h6"/>
    <path fill="#fffdae" d="m39 29 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm121-18 2 7 6 2-6 2-2 7-2-7-6-2 6-2Z"/>
  </svg>`;
}

const emblems = {
  easy: `<g transform="rotate(25 40 40)"><circle cx="40" cy="10" r="6" fill="none" stroke="#ffcc5a" stroke-width="4"/>
    <circle cx="40" cy="42" r="28" fill="#fff3cc" stroke="#ffbd40" stroke-width="6"/>
    <path fill="#f15e59" d="M40 18 31 42h18Z"/><path fill="#277fb0" d="M40 66 31 42h18Z"/>
    <circle cx="40" cy="42" r="5" fill="#183b55"/><path stroke="#db9837" stroke-width="3" d="M19 42h6m30 0h6"/></g>`,
  medium: `<path d="M30 23V11h20v12" fill="none" stroke="#ffe0a1" stroke-width="6"/>
    <rect x="13" y="19" width="54" height="50" rx="10" fill="#3275ce"/><rect x="8" y="43" width="64" height="20" rx="6" fill="#3e93ec"/>
    <rect x="13" y="18" width="54" height="25" rx="9" fill="#79cfff"/><rect x="22" y="42" width="36" height="22" rx="6" fill="#164872"/>
    <path stroke="#ffa940" stroke-width="6" d="M26 34v15m28-15v15"/><path stroke="#ffe39b" stroke-width="3" d="M26 51h28"/>`,
  hard: `<path fill="#f89e1a" d="M8 21 25 34 40 11l15 23 17-13-9 42H17Z"/>
    <path fill="#ffdd60" d="m8 21 17 13 15-23 15 23 17-13-8 32H16Z"/>
    <path fill="#fff1a2" d="M8 21 25 34l-6 17Zm32-10 6 29H34Z"/><path fill="#f55572" d="m40 29 8 10-8 11-8-11Z"/>
    <path stroke="#ffe991" stroke-width="6" stroke-linecap="round" d="M17 61h46M8 21h.1M40 11h.1M72 21h.1"/>`
};
export function emblem(level) {
  return `<svg viewBox="0 0 80 80" aria-hidden="true" class="voy-emblem">${emblems[level]}</svg>`;
}
