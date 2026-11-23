/**
 * tool-art.js — gli strumenti disegnati, sdraiati con la punta verso il foglio.
 *
 * Nella barra a sinistra ogni strumento e' un oggetto riconoscibile a colpo
 * d'occhio (un pastello, un pennello, una bomboletta...), non un'icona a fil di
 * ferro: una bimba che non legge sceglie quello che *vede*. La parte che
 * colora (la punta, il corpo del pastello, la vernice nel secchiello) e'
 * dipinta con il colore scelto (`var(--accent)`), cosi' la barra dice anche
 * "stai usando questo colore".
 *
 * Griglia 100x48, contorni blu notte come il resto dell'interfaccia.
 */

const NAVY = '#1b2440';
const S = `stroke="${NAVY}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const K = 'class="k"';                       // riempito col colore scelto
const SHADE = `fill="${NAVY}" opacity=".16"`; // ombra piatta sopra un colore

function star(cx, cy, R, r, n = 5) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
}

const ART = {
  pennarello: `
    <rect x="6" y="13" width="56" height="22" rx="7" fill="#fff" ${S}/>
    <rect x="16" y="13" width="9" height="22" ${K} ${S}/>
    <path d="M62 15h12v18H62z" ${K} ${S}/>
    <path d="M62 27h12v6H62z" ${SHADE}/>
    <path d="M74 18l17 4.5v3L74 30z" ${K} ${S}/>`,

  pastello: `
    <path d="M6 13h58v22H6a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3z" ${K} ${S}/>
    <rect x="15" y="13" width="38" height="22" fill="#fff" ${S}/>
    <path d="M20 19c4 3 8-3 12 0s8-3 12 0 6 0 6 0M20 29c4 3 8-3 12 0s8-3 12 0 6 0 6 0" fill="none" class="ks" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M64 15l24 7.5v3L64 33z" ${K} ${S}/>
    <path d="M64 27l24-1.5L64 33z" ${SHADE}/>`,

  pennello: `
    <path d="M4 20h38l8-3v14l-8-3H4a4 4 0 0 1 0-8z" fill="#e9a35b" ${S}/>
    <path d="M8 25h32" stroke="#b86f2c" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="50" y="15" width="12" height="18" rx="2" fill="#c9cfd8" ${S}/>
    <path d="M62 14c14 0 25 5 32 10-7 5-18 10-32 10z" ${K} ${S}/>
    <path d="M62 27c12 1 22 0 32-3-7 5-18 10-32 10z" ${SHADE}/>`,

  matita: `
    <rect x="4" y="15" width="12" height="18" rx="4" fill="#ff9ecb" ${S}/>
    <rect x="13" y="15" width="7" height="18" fill="#c9cfd8" ${S}/>
    <rect x="20" y="15" width="48" height="18" ${K} ${S}/>
    <path d="M20 27h48v6H20z" ${SHADE}/>
    <path d="M68 15l22 9-22 9z" fill="#f7d7a8" ${S}/>
    <path d="M83 21l7 3-7 3z" ${K} ${S}/>`,

  spruzzo: `
    <rect x="6" y="10" width="52" height="28" rx="9" ${K} ${S}/>
    <rect x="16" y="16" width="30" height="16" rx="5" fill="#fff" ${S}/>
    <rect x="58" y="16" width="9" height="16" rx="2" fill="#c9cfd8" ${S}/>
    <rect x="67" y="19" width="8" height="10" rx="2" fill="#fff" ${S}/>
    <g class="kf" stroke="${NAVY}" stroke-width="1.6">
      <circle cx="82" cy="17" r="3"/><circle cx="88" cy="25" r="3.4"/><circle cx="82" cy="33" r="2.6"/>
      <circle cx="94" cy="17" r="2.4"/><circle cx="95" cy="32" r="2.2"/>
    </g>`,

  brillantini: `
    <path d="M6 39l46-19 3 6-46 19z" fill="#fff" ${S}/>
    <path d="M18 34l12-5 3 6-12 5z" ${K}/>
    <path d="${star(70, 21, 18, 8)}" fill="#ffd93d" ${S}/>
    <path d="${star(91, 40, 6, 2.2, 4)}" ${K} ${S} stroke-width="2"/>
    <path d="${star(47, 7, 5, 1.8, 4)}" ${K} ${S} stroke-width="2"/>
    <path d="${star(93, 7, 4, 1.5, 4)}" fill="#ff9ecb" ${S} stroke-width="2"/>`,

  arcobaleno: `
    <path d="M14 42a36 36 0 0 1 72 0" fill="none" stroke="${NAVY}" stroke-width="29"/>
    <path d="M14 42a36 36 0 0 1 72 0" fill="none" stroke="#ff4d6d" stroke-width="7"/>
    <path d="M21 42a29 29 0 0 1 58 0" fill="none" stroke="#ffd93d" stroke-width="7"/>
    <path d="M28 42a22 22 0 0 1 44 0" fill="none" stroke="#3aa0ff" stroke-width="7"/>
    <path d="M6 44a7 7 0 0 1 6-10 8 8 0 0 1 14 2 6 6 0 0 1 2 8z" fill="#fff" ${S}/>
    <path d="M72 44a7 7 0 0 1 6-10 8 8 0 0 1 14 2 6 6 0 0 1 2 8z" fill="#fff" ${S}/>`,

  riempi: `
    <path d="M66 26c8 2 12 7 12 13" fill="none" stroke="${NAVY}" stroke-width="9" stroke-linecap="round"/>
    <path d="M66 26c8 2 12 7 12 13" fill="none" class="ks" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="80" cy="41" rx="16" ry="5" ${K} ${S}/>
    <g transform="rotate(-28 40 24)">
      <path d="M22 12a18 14 0 0 1 36 0" fill="none" ${S}/>
      <path d="M20 14h40l-5 28H25z" fill="#9edcff" ${S}/>
      <path d="M22 26h36l-3 16H25z" ${SHADE}/>
      <ellipse cx="40" cy="14" rx="20" ry="5" ${K} ${S}/>
    </g>`,

  gomma: `
    <path d="M12 20l14-10h62l-14 10z" fill="#ffc6de" ${S}/>
    <path d="M74 20l14-10v18l-14 10z" fill="#7cc4f0" ${S}/>
    <rect x="12" y="20" width="62" height="18" rx="2" fill="#9edcff" ${S}/>
    <rect x="12" y="20" width="28" height="18" rx="2" fill="#ff9ecb" ${S}/>`,

  sticker: `
    <path d="${star(76, 24, 18, 8.5)}" fill="#ff9ecb" ${S}/>
    <circle cx="36" cy="24" r="19" fill="#ffd93d" ${S}/>
    <circle cx="29" cy="20" r="2.8" fill="${NAVY}"/><circle cx="43" cy="20" r="2.8" fill="${NAVY}"/>
    <path d="M27 28c4 5 14 5 18 0" fill="none" ${S}/>
    <circle cx="24" cy="27" r="3" fill="#ff7b54" opacity=".5"/><circle cx="48" cy="27" r="3" fill="#ff7b54" opacity=".5"/>`,

  // non e' uno strumento ma vive nella stessa colonna: salva nelle foto
  salva: `
    <rect x="24" y="8" width="52" height="36" rx="9" fill="#f7a26b" ${S}/>
    <rect x="24" y="30" width="52" height="14" rx="0" ${SHADE}/>
    <rect x="58" y="3" width="12" height="7" rx="2" fill="#fff" ${S}/>
    <circle cx="48" cy="26" r="12" fill="#fff" ${S}/>
    <circle cx="48" cy="26" r="6" fill="#9edcff" ${S}/>
    <circle cx="68" cy="16" r="2.6" fill="#fff"/>`,
};

/** L'illustrazione di uno strumento: un <svg> che si adatta al bottone. */
export function toolArt(name) {
  const body = ART[name] || ART.sticker;
  return `<svg class="art" viewBox="0 0 100 48" aria-hidden="true">${body}</svg>`;
}

export const TOOL_ART = Object.keys(ART);
