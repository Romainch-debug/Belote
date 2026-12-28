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
