// Live layer for the web decks: the student page follows the presenter's slide,
// polls count votes, and anyone can post an anonymous question. The presenter's
// notes load only after the presenter signs in. Data lives in a Firebase
// Realtime Database; without a filled-in firebase-config.js the deck still works
// as plain slides.
const tag = document.querySelector('script[data-deck]');
const DECK_ID = tag.dataset.deck;
const ROLE = tag.dataset.role;               // "student" or "presenter"
const D = window.DECK;
const CFG = window.FIREBASE_CONFIG || {};
const side = document.getElementById('sidebody');
const fab = document.getElementById('fab');
const small = () => matchMedia('(max-width:600px)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

function notesHtml(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean)
    .map(l => '<p>' + esc(l).replace(/(【[^】]*】)/g, '<b>$1</b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') + '</p>').join('');
}

if (!CFG.apiKey || !CFG.databaseURL) {
  side.innerHTML = '<p><b>Live features are off.</b><br>firebase-config.js has not been filled in, so slides do not follow the presenter and polls are not counted.</p>';
} else {
  start().catch(e => {
    console.error(e);
    side.innerHTML = '<p><b>Live features could not start.</b><br>Check the network, then reload the page.</p>';
  });
}

async function start() {
  const base = window.FB_BASE || 'https://www.gstatic.com/firebasejs/12.17.1';
  const [A, U, B] = await Promise.all([
    import(base + '/firebase-app.js'), import(base + '/firebase-auth.js'), import(base + '/firebase-database.js')]);
  const app = A.initializeApp(CFG);
  const auth = U.getAuth(app);
  const db = B.getDatabase(app);
  const R = p => B.ref(db, p);
  let uid = null, isPresenter = false;

  // ---------- polls: one vote per device, counts for everyone ----------
  const pollSlides = [...document.querySelectorAll('.slide')].filter(s => s.querySelector('.poll'));
  const pollVotes = {};
  pollSlides.forEach(sl => {
    const hint = sl.querySelector('.hint');
    if (hint) hint.textContent = 'Tap a card to answer. Results update live.';
    sl.querySelectorAll('.opt').forEach(o => {
      const c = document.createElement('span');
      c.className = 'cnt';
      c.style.cssText = 'position:absolute;top:6px;right:12px;font-size:26px;font-weight:300;color:#0097a7';
      o.appendChild(c);
    });
    B.onValue(R(`polls/${DECK_ID}/${sl.id}`), snap => { pollVotes[sl.id] = snap.val() || {}; paintVotes(sl); });
  });
  function paintVotes(sl) {
      const hint = sl.querySelector('.hint');
      const votes = pollVotes[sl.id] || {};
      const n = { A: 0, B: 0, C: 0, D: 0 };
      Object.values(votes).forEach(v => { if (v in n) n[v]++; });
      sl.querySelectorAll('.opt').forEach(o => {
        const L = o.querySelector('.L').textContent.trim();
        o.querySelector('.cnt').textContent = n[L] ? n[L] : '';
        if (uid) o.classList.toggle('mine', votes[uid] === L);
      });
      const total = Object.keys(votes).length;
      if (hint) hint.textContent = total ? total + ' answered · tap a card to answer' : 'Tap a card to answer. Results update live.';
  }
  document.addEventListener('click', e => {         // runs after the deck's own toggle of .mine
    const o = e.target.closest('.opt');
    if (!o || !uid || ROLE !== 'student') return;
    const sl = o.closest('.slide');
    const L = o.querySelector('.L').textContent.trim();
    const p = R(`polls/${DECK_ID}/${sl.id}/${uid}`);
    (o.classList.contains('mine') ? B.set(p, L) : B.remove(p)).catch(err => console.error(err));
  });

  // ---------- questions ----------
  let qList = [];
  function renderQuestions(box) {
    if (!box) return;
    box.innerHTML = qList.length ? '' : '<p style="color:#8c8486">No questions yet.</p>';
    qList.slice().reverse().forEach(q => {
      const d = document.createElement('div');
      d.style.cssText = 'border-top:1px solid #e2dadc;padding:8px 0;font-size:14px';
      const meta = document.createElement('div');
      meta.style.cssText = 'color:#8c8486;font-size:12px';
      const k = D.ids.indexOf(q.slide);
      meta.textContent = (k >= 0 ? 'p.' + (k + 1) + ' · ' : '') + new Date(q.t || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const t = document.createElement('div');
      t.textContent = q.text;
      d.append(meta, t);
      if (isPresenter) {
        const b = document.createElement('button');
        b.textContent = 'Hide';
        b.style.cssText = 'margin-top:4px;font-size:12px;border:1px solid #ccc;border-radius:6px;background:none;cursor:pointer;padding:2px 10px;color:inherit';
        b.onclick = () => B.remove(R(`questions/${DECK_ID}/${q.key}`)).catch(err => console.error(err));
        d.appendChild(b);
      }
      box.appendChild(d);
    });
  }
  function listenQuestions() {
    B.onValue(B.query(R(`questions/${DECK_ID}`), B.limitToLast(100)), snap => {
      const v = snap.val() || {};
      qList = Object.entries(v).map(([key, q]) => ({ key, ...q })).sort((a, b) => (a.t || 0) - (b.t || 0));
      fab.textContent = qList.length ? (small() ? `Q (${qList.length})` : `Questions (${qList.length})`) : (ROLE === 'student' ? (small() ? 'Ask' : 'Ask a question') : 'Questions');
      renderQuestions(document.getElementById('qlist'));
    });
  }

  if (ROLE === 'student') {
    // ---------- student: anonymous sign-in, follow, ask ----------
    side.innerHTML = '<p><b>Ask a question</b><br><span style="color:#8c8486;font-size:13px">Anonymous: classmates see only the text.</span></p>' +
      '<textarea id="qtext" maxlength="300" rows="3" style="width:100%;font:16px inherit;padding:8px;border-radius:8px;border:1px solid #ccc"></textarea>' +
      '<button id="qsend" style="margin-top:6px;min-height:40px;padding:0 18px;border:0;border-radius:8px;background:#0097a7;color:#fff;font-weight:600;cursor:pointer">Send</button>' +
      '<span id="qmsg" style="margin-left:10px;font-size:13px;color:#8c8486"></span><div id="qlist" style="margin-top:12px;max-height:46vh;overflow:auto"></div>';
    const qtext = document.getElementById('qtext'), qmsg = document.getElementById('qmsg');
    let last = 0;
    document.getElementById('qsend').onclick = async () => {
      const text = qtext.value.trim();
      if (!text || !uid) return;
      if (Date.now() - last < 10000) { qmsg.textContent = 'Wait a few seconds.'; return; }
      last = Date.now();
      try {
        await B.push(R(`questions/${DECK_ID}`), { text: text.slice(0, 300), t: B.serverTimestamp(), uid, slide: D.ids[D.idx()] });
        qtext.value = ''; qmsg.textContent = 'Sent.';
      } catch (err) { console.error(err); qmsg.textContent = 'Not sent. Try again.'; }
    };

    const fb = document.getElementById('bfollow');
    let following = true, presenterIdx = -1, presenterStep = 0, remote = false;
    const paint = () => {
      fb.hidden = presenterIdx < 0;
      fb.textContent = small() ? (following ? 'Following' : 'Follow') : (following ? 'Following presenter' : 'Follow presenter');
      fb.style.background = following ? '#0097a7' : '';
      fb.style.color = following ? '#fff' : '';
    };
    let settle = null;
    const jump = () => {
      if (presenterIdx < 0) return;
      clearTimeout(settle);
      remote = true;
      if (presenterIdx !== D.idx()) (D.goTo ? D.goTo(presenterIdx, presenterStep) : D.go(presenterIdx, false));
      else if (D.setStep) D.setStep(presenterStep);
      // the page may still be laying itself out (a phone turning, fonts arriving): check again
      settle = setTimeout(() => {
        if (following && presenterIdx >= 0 && D.idx() !== presenterIdx) (D.goTo ? D.goTo(presenterIdx, presenterStep) : D.go(presenterIdx, false));
        else if (following && D.setStep && D.step && D.step() !== presenterStep) D.setStep(presenterStep);
        settle = setTimeout(() => { remote = false; }, 600);
      }, 600);
    };
    fb.onclick = () => { following = !following; if (following) jump(); paint(); };
    D.onShow.push(i => { if (!remote && following && presenterIdx >= 0 && i !== presenterIdx) { following = false; paint(); } });
    B.onValue(R(`live/${DECK_ID}`), snap => {
      const v = snap.val();
      presenterIdx = v && typeof v.id === 'string' ? D.ids.indexOf(v.id) : -1;
      presenterStep = v && Number.isInteger(v.s) ? v.s : 0;
      if (following) jump();
      paint();
    });

    U.onAuthStateChanged(auth, u => { uid = u ? u.uid : null; pollSlides.forEach(paintVotes); });
    listenQuestions();
    try {
      // reuse the anonymous account this browser already has; make one only the first time
      if (auth.authStateReady) await auth.authStateReady();
      if (!auth.currentUser) await U.signInAnonymously(auth);
    } catch (err) {
      console.error(err);
      side.insertAdjacentHTML('afterbegin', '<p style="color:#e04870;font-size:13px">Voting and questions are not available on this device right now. The slides still follow the presenter.</p>');
    }
    return;
  }

  // ---------- presenter: sign in, broadcast the slide, notes, moderation ----------
  const bar = document.getElementById('bar');
  const liveBtn = document.createElement('button');
  liveBtn.hidden = true;
  bar.insertBefore(liveBtn, document.getElementById('fab'));
  let broadcasting = true, timer = null;
  const paintLive = () => {
    liveBtn.textContent = broadcasting ? '● Live: students follow' : 'Live paused';
    liveBtn.style.background = broadcasting ? '#e04870' : '';
    liveBtn.style.color = broadcasting ? '#fff' : '';
  };
  const send = () => {
    if (!isPresenter || !broadcasting) return;
    const i = D.idx();
    B.set(R(`live/${DECK_ID}`), { id: D.ids[i], i, s: D.step ? D.step() : 0, t: B.serverTimestamp() }).catch(err => console.error(err));
  };
  liveBtn.onclick = () => { broadcasting = !broadcasting; paintLive(); send(); };
  D.onShow.push(() => { clearTimeout(timer); timer = setTimeout(send, 350); paintPoll(); });
  if (D.onStep) D.onStep.push(() => { clearTimeout(timer); timer = setTimeout(send, 120); });

  function paintPoll() {
    const el = document.getElementById('preset');
    if (!el) return;
    const sl = document.querySelectorAll('.slide')[D.idx()];
    el.hidden = !sl.querySelector('.poll');
  }

  function signedOut() {
    isPresenter = false; liveBtn.hidden = true;
    side.innerHTML = '<p><b>Presenter sign-in</b><br><span style="font-size:13px;color:#8c8486">Your notes, the live slide and moderation start after you sign in.</span></p>' +
      '<form id="pform"><input id="pemail" type="email" autocomplete="username" placeholder="E-mail" style="width:100%;font-size:16px;padding:8px;margin:4px 0;border-radius:8px;border:1px solid #ccc">' +
      '<input id="ppass" type="password" autocomplete="current-password" placeholder="Password" style="width:100%;font-size:16px;padding:8px;margin:4px 0;border-radius:8px;border:1px solid #ccc">' +
      '<button style="margin-top:6px;min-height:40px;padding:0 18px;border:0;border-radius:8px;background:#0097a7;color:#fff;font-weight:600;cursor:pointer">Sign in</button></form><p id="pmsg" style="color:#e04870;font-size:13px"></p>';
    document.getElementById('pform').onsubmit = async e => {
      e.preventDefault();
      try { await U.signInWithEmailAndPassword(auth, document.getElementById('pemail').value.trim(), document.getElementById('ppass').value); }
      catch (err) { document.getElementById('pmsg').textContent = 'Sign-in failed. Check the e-mail and password.'; }
    };
    document.getElementById('side').classList.add('on');
  }

  function signedIn(u) {
    uid = u.uid; isPresenter = true; liveBtn.hidden = false; paintLive();
    side.innerHTML = '<p><b>Questions</b> <button id="pout" style="float:right;font-size:12px;border:1px solid #ccc;border-radius:6px;background:none;cursor:pointer;padding:2px 10px;color:inherit">Sign out</button></p>' +
      '<button id="preset" hidden style="font-size:13px;border:1px solid #e04870;color:#e04870;border-radius:6px;background:none;cursor:pointer;padding:4px 10px">Clear the votes on this slide</button>' +
      '<div id="qlist" style="margin-top:8px;max-height:60vh;overflow:auto"></div>';
    document.getElementById('pout').onclick = () => U.signOut(auth);
    document.getElementById('preset').onclick = () => {
      const sl = document.querySelectorAll('.slide')[D.idx()];
      B.remove(R(`polls/${DECK_ID}/${sl.id}`)).catch(err => console.error(err));
    };
    paintPoll();
    renderQuestions(document.getElementById('qlist'));
    B.onValue(R(`notes/${DECK_ID}`), snap => {
      const raw = snap.val() || {};
      const out = {};
      Object.keys(raw).forEach(k => { out[k] = notesHtml(raw[k]); });
      D.setNotes(out);
    }, err => {
      console.error(err);
      D.setNotes({});
      document.getElementById('side').classList.add('on');
      side.insertAdjacentHTML('afterbegin', '<p style="color:#e04870;font-size:13px">This account is not the presenter account in the database settings, so notes and the live slide are off.</p>');
      isPresenter = false; liveBtn.hidden = true;
    });
    send();
  }

  listenQuestions();
  U.onAuthStateChanged(auth, u => { if (u && !u.isAnonymous) signedIn(u); else signedOut(); });
}
