(() => {
  const profil = () => { try { return JSON.parse(localStorage.profil); } catch {} };
  window.social = async (action = '', extra = {}) => {
    const p = profil(); if (!p) return null;
    return (await fetch('/social', { method: 'POST', body: JSON.stringify({ pid: p.pid, nom: p.nom, av: p.avatar, action, ...extra }) })).json();
  };
  const boite = (css, texte) => { const e = document.createElement('div'); e.style.cssText = 'position:fixed;z-index:99;background:#101f3f;color:#fff;border:3px solid #f4c04e;border-radius:18px;padding:14px;text-align:center;font:600 1.1rem system-ui;box-shadow:0 10px 30px #000b;left:4vw;right:4vw;' + css; e.textContent = texte; document.body.append(e); return e; };
  const bouton = (p, texte, clic) => { const b = document.createElement('button'); b.textContent = texte; b.style.cssText = 'font:700 1.1rem system-ui;margin:6px;padding:12px 18px;border:0;border-radius:12px;background:#f4c04e;color:#0b1830'; b.onclick = clic; p.append(b); };
  window.choisirAmi = async (jeu, code) => {
    const r = await social(), e = boite('top:8vh;max-height:80vh;overflow:auto', r.amis.length ? '👥 Qui inviter ?' : 'Aucun ami. Ajoutez-en depuis l’accueil.');
    r.amis.forEach(a => { const l = document.createElement('div'); e.append(l); bouton(l, `${a.enLigne ? '🟢' : '⚪'} ${a.av} ${a.nom}`, async () => { await social('inviter', { cible: a.id, jeu, code }); e.textContent = '✅ Invitation envoyée à ' + a.nom; setTimeout(() => e.remove(), 1500); }); });
    bouton(e, 'Fermer', () => e.remove());
  };
  let affichee;
  async function veille() {
    try {
      const r = await social(); if (!r) return;
      window.quandSocial?.(r);
      const i = r.invitation;
      if (!i || affichee?.t === i.t) return;
      affichee?.e.remove();
      const e = boite('top:10px', `🎮 ${i.de} vous invite à jouer : ${i.jeu}`); affichee = { t: i.t, e };
      e.append(document.createElement('br'));
      bouton(e, '✅ Rejoindre', async () => { await social('vu'); location.href = i.jeu === 'belote' ? '/belote?table=' + i.code : `/jeux?jeu=${i.jeu}&code=${i.code}`; });
      bouton(e, '❌ Refuser', () => { social('vu'); e.remove(); });
    } catch {}
  }
  veille(); setInterval(veille, 4000);
})();
document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="/manifest.json">');

/* ===== Décors : un univers par jeu ===== */
(() => {
  const UNIVERS = {
    poker: ['🎰', 'Casino Royal · les jetons sont sur la table', ['♠','♥','♦','♣','🪙']],
    echecs: ['🏰', 'La salle du trône · protégez votre roi', ['✨','♞','♜','✨','♛']],
    dames: ['☕', 'Le café du coin · à vous de prendre', ['🍂','☕','🍂','🥐']],
    puissance4: ['🕹️', 'Arcade 1985 · insérez un jeton', ['🔴','🟡','⭐','👾']],
    othello: ['🎋', 'Le jardin zen · tout peut se retourner', ['🍃','🌸','🍃','🎋']],
    gomoku: ['🏮', 'La nuit des lanternes · cinq pierres alignées', ['🏮','🌸','🎋','✨']],
    bataille: ['🚢', 'Poste de commandement · à vos canons', ['🫧','⚓','🫧','🐟']],
    belote: ['🥖', 'Le bistrot · belote et rebelote', ['♠','♥','♦','♣','🥖']]
  };
  const lancer = () => {
    const jeu = location.pathname === '/jeux' ? new URLSearchParams(location.search).get('jeu') || 'poker' : document.getElementById('bsolde') ? 'belote' : null;
    const u = UNIVERS[jeu];
    if (!u) return;
    document.body.classList.add('d-' + jeu);
    const css = document.createElement('style');
    css.textContent = `
.flotte{position:fixed;top:-40px;pointer-events:none;z-index:-1;opacity:.35;animation:flotte linear infinite;color:#f4c04e}
@keyframes flotte{to{transform:translateY(110vh) rotate(360deg)}}
.d-belote .flotte{z-index:1;opacity:.1}
.banniere{margin:6px auto;max-width:460px;padding:14px;border-radius:22px;background:#0008;border:2px solid var(--a);box-shadow:0 0 22px var(--a),inset 0 0 30px #000a;font:italic 1rem Georgia}
.banniere b{display:block;font-size:4rem;animation:respire 3s ease-in-out infinite}
@keyframes respire{50%{transform:scale(1.15) rotate(4deg)}}
.banniere:has(+#menu:empty){display:none}
body[class*="d-"]:not(.d-belote){background-attachment:fixed}
.d-poker{--a:#ff2e88;background:radial-gradient(ellipse at 50% 45%,#12804a 0 30%,#075230 55%,#4a2108 57%,#1c0b02 61%,#14021f 63%,#05010a)}
.d-echecs{--a:#ff9d2e;background:radial-gradient(circle at 0 30%,#ff8a1f55,transparent 35%),radial-gradient(circle at 100% 30%,#ff8a1f55,transparent 35%),repeating-linear-gradient(0deg,#0006 0 3px,transparent 3px 46px),repeating-linear-gradient(90deg,#0004 0 3px,transparent 3px 90px),#2b2a36}
.d-dames{--a:#e0a458;background:radial-gradient(circle at 50% 20%,#ffd28a44,transparent 55%),repeating-linear-gradient(90deg,#0005 0 2px,transparent 2px 64px),repeating-linear-gradient(88deg,#5a3018 0 9px,#6b3b1f 9px 17px,#4d2813 17px 23px)}
.d-puissance4{--a:#00e5ff;background:linear-gradient(transparent 60%,#ff2bd655),repeating-linear-gradient(0deg,#00e5ff22 0 1px,transparent 1px 34px),repeating-linear-gradient(90deg,#00e5ff22 0 1px,transparent 1px 34px),#0b0424}
.d-othello{--a:#9fe870;background:repeating-radial-gradient(circle at 15% 85%,#ffffff12 0 3px,transparent 3px 20px),linear-gradient(160deg,#2f5d46,#0f2a20)}
body[class*="d-"]:not(.d-belote) h1{color:#fff;text-shadow:0 0 8px var(--a),0 0 22px var(--a)}
body[class*="d-"]:not(.d-belote) .boite{border-color:var(--a);background:#000a}
.d-poker .c{width:58px;height:84px;font-weight:700;background:linear-gradient(145deg,#fff,#e6e0d0);border:1px solid #b9a46a}
.d-poker .c.dos{background:repeating-linear-gradient(45deg,#8d1230 0 5px,#c9a13b 5px 7px);border:3px solid #fff}
.d-echecs #plateau{border:12px ridge #8a5a2b;box-shadow:0 14px 40px #000,0 0 30px #ff9d2e66}
.d-echecs.classique #plateau{--c1:#e8cfa0;--c2:#7a4a26}
.d-dames #plateau{border:12px ridge #5a2f14;box-shadow:0 14px 40px #000}
.d-othello #plateau{border:12px ridge #3b2a18;box-shadow:0 14px 40px #000}
.d-othello.classique #plateau{--c1:#1f8a52;--c2:#1c7d4a}.d-othello #plateau div{box-shadow:inset 0 0 0 1px #0006}
.d-puissance4 #plateau{border:10px solid #1246c9;border-radius:18px;background:#1246c9;box-shadow:0 0 35px #00e5ff}
.d-puissance4 #plateau div{background:radial-gradient(circle,#0b0424 0 62%,#0a2a80 64% 68%,#1a55e0 70%);overflow:visible}
:is(.d-dames,.d-othello,.d-puissance4) #plateau span{width:80%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;font-size:0;box-shadow:0 4px 0 #0007,inset 0 0 0 3px #0003,inset 0 0 0 7px #fff2}
:is(.d-dames,.d-othello) #plateau span.w{background:radial-gradient(circle at 35% 30%,#fff,#cfc6b4)}
:is(.d-dames,.d-othello) #plateau span.b{background:radial-gradient(circle at 35% 30%,#666,#0b0b0b)}
.d-puissance4 #plateau span.w{background:radial-gradient(circle at 35% 30%,#fff6a8,#f2b700)}
.d-puissance4 #plateau span.b{background:radial-gradient(circle at 35% 30%,#ff8a8a,#c40f1f)}
#plateau span[data-dame]::after{content:'♛';font-size:calc(min(96vw,74dvh)/var(--n)*.5);color:#d99a00;text-shadow:0 1px 2px #000}
#plateau div.cible::before{content:'';position:absolute;width:12px;height:12px;border-radius:50%;background:#3df0a0;box-shadow:0 0 10px #3df0a0}#plateau div{position:relative}`;
    css.textContent += `
.d-gomoku{--a:#ff5a4d;background:radial-gradient(circle at 80% 8%,#fff7d6 0 30px,#fff7d622 32px 90px,transparent 95px),linear-gradient(#1a0b2e,#5c1222)}
.d-gomoku.classique #plateau{--c1:#e3b56b;--c2:#dcab5f}.d-gomoku #plateau{border:10px ridge #7a1d1d}.d-gomoku #plateau div{box-shadow:inset 0 0 0 1px #5a3a1088}
.d-bataille{--a:#38f5c9;background:repeating-radial-gradient(circle at 50% 55%,#38f5c922 0 2px,transparent 2px 70px),linear-gradient(#03243a,#010b16)}
.d-bataille.classique #plateau{--c1:#0b5678;--c2:#0a4c6c}.d-bataille #plateau{border:8px solid #1d3b47;box-shadow:0 0 30px #38f5c977}.d-bataille #plateau div{box-shadow:inset 0 0 0 1px #38f5c955}
:is(.d-gomoku,.d-bataille) #plateau span{width:80%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center}
.d-gomoku #plateau span{font-size:0;box-shadow:0 2px 3px #0009}.d-gomoku #plateau span.w{background:radial-gradient(circle at 35% 30%,#fff,#d8d0c0)}.d-gomoku #plateau span.b{background:radial-gradient(circle at 35% 30%,#666,#000)}
.d-bataille #plateau span.b{background:radial-gradient(#ffd23f,#e3341c 60%,transparent 72%);color:#fff}
#flotte{display:grid;grid-template-columns:repeat(8,22px);justify-content:center;gap:1px}#flotte i{height:22px;background:#0b5678;font:normal .8rem/22px system-ui}
/* menus */
.banniere{padding:6px;font-size:.85rem}.banniere b{font-size:2.4rem}
#menu .icones{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-width:520px;margin:10px auto}
#menu .icones button{min-height:0;height:56px;margin:0;padding:2px;font-size:.7rem;border:1px solid var(--a)}#menu .icones b{font-size:1.3rem}
#menu .tuiles{max-width:520px;margin:10px auto;gap:12px}#menu .tuiles button{min-height:0;margin:0;color:#fff;font-size:1.15rem;border:3px solid var(--a)}
@media(orientation:landscape){#menu .icones{grid-template-columns:repeat(7,1fr);max-width:720px}.banniere b{display:inline;font-size:1.4rem;margin-right:8px}}
.d-poker #menu .tuiles button{width:min(42vw,30vh,190px);aspect-ratio:1;justify-self:center;border-radius:50%;border:10px dashed #fff;background:radial-gradient(#d11f4f,#7a0b2a)}
.d-echecs #menu .tuiles button{height:27vh;border-radius:6px;clip-path:polygon(0 0,100% 0,100% 82%,50% 100%,0 82%);background:linear-gradient(#8d1b1b,#4a0d0d);padding-bottom:26px}
.d-echecs #menu .icones button{border-radius:4px;background:linear-gradient(#5a5866,#33323d)}
.d-dames #menu .tuiles{grid-template-columns:1fr}.d-dames #menu .tuiles button{height:11vh;min-height:54px;border-radius:8px;background:repeating-linear-gradient(90deg,#8a5226 0 14px,#7a4620 14px 28px);text-shadow:0 2px 3px #000}
.d-dames #menu .icones button,.d-othello #menu .icones button{border-radius:50%;width:60px;height:60px;justify-self:center;font-size:.6rem}
.d-puissance4 #menu .tuiles button{height:22vh;border-radius:50%;background:radial-gradient(circle at 40% 30%,#ff7a7a,#b50d1d);box-shadow:0 10px 0 #5c050d}
.d-puissance4 #menu .tuiles button+button{background:radial-gradient(circle at 40% 30%,#fff08a,#d99a00);box-shadow:0 10px 0 #6b4a00;color:#221600}
.d-othello #menu .tuiles button{height:20vh;border-radius:60% 40% 55% 45%;background:radial-gradient(circle at 35% 30%,#555,#050505)}
.d-othello #menu .tuiles button+button{background:radial-gradient(circle at 35% 30%,#fff,#c9c2b2);color:#122}
.d-gomoku #menu .tuiles button{height:26vh;border-radius:45%/30%;background:repeating-linear-gradient(0deg,#d32f2f 0 16px,#b71c1c 16px 19px);box-shadow:0 0 30px #ff7a3d;border-color:#f4c04e}
.d-bataille #menu .tuiles{grid-template-columns:1fr}.d-bataille #menu .tuiles button{height:12vh;min-height:58px;border-radius:4px 24px;background:#06384fdd;box-shadow:inset 0 0 20px #38f5c977;text-transform:uppercase}`;
    document.head.append(css);
    for (let i = 0; i < 16; i++) {
      const f = document.createElement('span');
      f.className = 'flotte'; f.textContent = u[2][i % u[2].length]; f.setAttribute('aria-hidden', 'true');
      f.style.cssText = `left:${Math.random() * 96}%;font-size:${14 + Math.random() * 22}px;animation-duration:${9 + Math.random() * 12}s;animation-delay:-${Math.random() * 20}s`;
      document.body.append(f);
    }
    const menu = document.getElementById('menu');
    if (jeu !== 'belote' && menu) {
      const b = document.createElement('div'), e = document.createElement('b');
      b.className = 'banniere'; e.textContent = u[0]; b.append(e, u[1]); menu.before(b);
    }
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', lancer) : lancer();
})();

/* ===== Barre d'onglets en bas à droite ===== */
window.barreOnglets = liste => {
  document.body.classList.add('onglets');
  const css = document.createElement('style'), barre = document.createElement('nav');
  css.textContent = `#barre{position:fixed;right:max(6px,env(safe-area-inset-right));bottom:max(6px,env(safe-area-inset-bottom));z-index:15;display:flex;padding:4px;gap:2px;border-radius:18px;background:#06101ff5;border:2px solid var(--a,#f4c04e);box-shadow:0 6px 20px #000a;max-width:calc(100vw - 12px)}
#barre button{width:66px;height:52px;margin:0;padding:2px;border:0;border-radius:13px;background:none;box-shadow:none;color:#cfd8ee;font:600 .68rem system-ui}
#barre b{display:block;font-size:1.3rem}#barre button.actif{background:var(--a,#f4c04e);color:#0b1020}
body.onglets #page,body.onglets .voile:not(#entree){padding-bottom:80px}body.onglets{padding-bottom:74px}
#menu~#page>button:first-child{display:none}
body:has(#menu:empty) #barre,body:has(#accueil[hidden]) #barre,body.jeu #barre{display:none}
body.jeu,body:has(#menu:empty){padding-bottom:8px}`;
  barre.id = 'barre';
  const choisir = n => [...barre.children].forEach((b, i) => b.classList.toggle('actif', i === n));
  liste.forEach(([icone, nom, action], n) => {
    const b = document.createElement('button'), i = document.createElement('b');
    i.textContent = icone; b.append(i, nom); b.onclick = () => { choisir(n); action(); }; barre.append(b);
  });
  document.head.append(css); document.body.append(barre); choisir(0);
  return choisir;
};

/* ===== Compte facultatif : e-mail et mot de passe ===== */
(() => {
  const appel = (url, corps) => fetch(url, { method: 'POST', body: JSON.stringify(corps) }).then(r => r.json());
  const lire = () => { try { return JSON.parse(localStorage.profil); } catch { return null; } };
  const avant = localStorage.profil;
  const envoyer = async () => {
    const texte = localStorage.profil, p = lire();
    if (!localStorage.compte || !p || texte === localStorage.synchro) return;
    await appel('/profil', { pid: p.pid, data: p }); localStorage.synchro = texte;
  };
  // Au chargement : reprendre la version du serveur si cet appareil n'a rien de plus récent
  (async () => {
    const p = lire(); if (!localStorage.compte || !p) return;
    const distant = await appel('/profil', { pid: p.pid });
    if (distant && avant === localStorage.synchro && JSON.stringify(distant) !== avant) {
      localStorage.profil = localStorage.synchro = JSON.stringify(distant); location.reload();
    } else await envoyer();
  })().catch(() => {});
  setInterval(() => envoyer().catch(() => {}), 4000);

  window.fenetreCompte = () => {
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;inset:0;z-index:60;background:#081020f5;color:#fff;overflow:auto;padding:20px;font:600 1rem system-ui;text-align:center';
    const ajout = (type, texte, clic) => {
      const e = document.createElement(type); e.textContent = texte || ''; if (clic) e.onclick = clic;
      e.style.cssText = 'display:block;width:min(100%,340px);margin:8px auto;box-sizing:border-box;font:inherit;' + (type === 'button' ? 'padding:12px;border:0;border-radius:12px;background:#f4c04e;color:#0b1830' : type === 'input' ? 'padding:12px;border-radius:12px;border:2px solid #f4c04e;background:#fff;color:#000' : '');
      f.append(e); return e;
    };
    ajout('h2', '📧 Mon compte');
    if (localStorage.compte) {
      ajout('p', 'Connecté : ' + localStorage.compte);
      ajout('button', 'Se déconnecter', async () => { try { await envoyer(); } catch { return alert('Serveur indisponible, réessayez.'); } ['profil', 'compte', 'synchro'].forEach(k => localStorage.removeItem(k)); location.href = '/'; });
    } else ajout('p', 'Facultatif : pour retrouver votre compte sur un autre appareil.');
    const mail = ajout('input'), mdp = ajout('input'), msg = ajout('p');
    mail.type = 'email'; mail.placeholder = 'Adresse e-mail'; mail.autocomplete = 'email';
    mdp.type = 'password'; mdp.placeholder = 'Mot de passe (8 caractères minimum)';
    const agir = async action => {
      msg.textContent = 'Patientez…';
      try {
        const p = lire();
        const r = await appel('/compte', { action, email: mail.value, mdp: mdp.value, pid: p?.pid, data: p });
        if (r.erreur) { msg.textContent = r.erreur; return; }
        if (action === 'supprimer') { delete localStorage.compte; msg.textContent = 'Compte supprimé.'; return; }
        localStorage.compte = r.email;
        if (r.data) localStorage.profil = JSON.stringify(r.data);
        localStorage.synchro = localStorage.profil; location.reload();
      } catch { msg.textContent = 'Serveur indisponible, réessayez.'; }
    };
    if (localStorage.compte) ajout('button', 'Supprimer mon compte (remplir les deux champs)', () => agir('supprimer'));
    else {
      if (lire()) ajout('button', 'Créer mon compte', () => agir('creer'));
      ajout('button', 'Me connecter', () => agir('connexion'));
    }
    ajout('button', 'Fermer', () => f.remove());
    document.body.append(f);
  };
  const bouton = () => {
    if (lire()) return;
    const b = document.createElement('button'); b.textContent = '📧 Déjà un compte ?'; b.onclick = window.fenetreCompte;
    b.style.cssText = 'position:fixed;top:8px;right:8px;z-index:50;padding:8px 12px;border:0;border-radius:12px;background:#f4c04e;color:#0b1830;font:700 .85rem system-ui';
    document.body.append(b);
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', bouton) : bouton();
})();
