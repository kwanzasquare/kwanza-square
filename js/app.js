/* Kwanza Square — screens, input, AI turns, tutorial, scoreboard. */
(function (KZ) {
  'use strict';

  var G = KZ.Geometry, E = KZ.Engine, AI = KZ.AI, R = KZ.Render, Gr = KZ.Grade, C = KZ.Cloud;
  var L = KZ.I18n, t = L.t;

  var cards = null;        // grading cards, one per side, for the current match

  var state = null;        // current match
  var view = null;         // built board
  var history = [];        // snapshots for Undo
  var selected = null;     // chosen soldier (movement phase)
  var staged = null;       // {type:'move',from,to} | {type:'capture',node} when confirm is on
  var thinking = false;    // AI is choosing
  var flashTimer = null;

  var settings = {
    sound: true,
    confirm: false,
    difficulty: 'normal',
    mode: 'ai',
    opponent: 'jade',    // colourway for the second side; gold is fixed
    pawns: 9,            // Martin's revised ruling
    roundsToWin: 2,      // 2 = best of three · 1 = single-round Quick Match
    arena: 'local',      // 'local' keeps everything on the phone · 'global' is ranked
    v: 2                 // settings version, for one-time migrations
  };

  var PAWNS_HINT = {
    10: '10 leaves only 4 free intersections, so rounds are nearly always decided by trapping rather than by capturing. This was the original count.',
    9: '9 is the standard game. Six free intersections give the board room to breathe, and trios decide rounds instead of just decorating them.',
    8: '8 leaves 8 free intersections — the most open game, with the most room to manoeuvre.'
  };

  // ------------------------------------------------------------------ helpers

  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function loadSettings() {
    try {
      var raw = localStorage.getItem('kwanza-settings');
      if (raw) {
        var saved = JSON.parse(raw);
        Object.assign(settings, saved);
        // The soldier count changed from 10 to 9. Anyone carrying the old
        // default should get the new one; a deliberate 8 is left alone.
        if (saved.v !== 2) {
          if (!saved.pawns || saved.pawns === 10) settings.pawns = 9;
          settings.v = 2;
        }
      }
      // saved settings from before the colour picker existed have no opponent
      if (!R.SOLDIERS[settings.opponent]) settings.opponent = 'jade';
    } catch (e) { /* private mode — defaults are fine */ }
  }
  function saveSettings() {
    try { localStorage.setItem('kwanza-settings', JSON.stringify(settings)); } catch (e) {}
  }

  // ------------------------------------------------------------- halftime
  //
  // Martin's ruling, in his own words: "You do not save the game to reopen.
  // You only save the result." A match is a football match — two halves, the
  // score kept between them, halftime as long as the player wants, extra time
  // only when it is 1-1. A finished round is finished.
  //
  // So this stores the SCORE and the history, never a position. Every round
  // begins from placement on an empty board, round 2 exactly like round 1,
  // which is why there is nothing here a player could reload to replay a round
  // that went badly. The hole closes by construction rather than by policing.
  //
  // One thing must travel with the score: the action log. The leaderboard
  // believes nothing the client says about the outcome and replays the whole
  // match on the server, so the moves already played have to survive the break
  // or a finished match could never be submitted. A log is history, not a
  // position — it cannot be loaded back onto a board — so it reopens nothing.
  //
  // THE SLOT IS USED ONCE. Written when a round ends, deleted the moment the
  // next round begins. Walk away in the middle of a half and the match is gone,
  // the same as walking off the pitch — which is also what stops "close the tab
  // while losing and try that round again".

  var HALFTIME = 'kwanza-halftime';
  var HALFTIME_V = 2;

  /**
   * A fingerprint of the rules this save was played under.
   *
   * A paused match is only submittable while the server can still replay it
   * under the same rules. If the soldier count or any rule ever changes, an old
   * save becomes unverifiable — so it is discarded on load, here, rather than
   * failing mysteriously at submit time weeks later in somebody else's hands.
   */
  function rulesSignature(m) {
    return [HALFTIME_V, E.PAWNS_PER_SIDE, E.ROUNDS_TO_WIN, E.DRAW_LIMIT,
            E.MIN_SOLDIERS, G.NODE_COUNT, G.trios.length,
            m.pawnsPerSide, m.roundsToWin, m.difficulty, m.mode].join(':');
  }

  function saveHalftime() {
    if (!state || state.matchOver) return;
    try {
      localStorage.setItem(HALFTIME, JSON.stringify({
        v: HALFTIME_V,
        rules: rulesSignature(state),
        at: Date.now(),
        round: state.round,
        scores: state.scores,
        startingPlayer: state.startingPlayer,
        roundHistory: state.roundHistory,
        actionLog: state.actionLog,
        mode: state.mode, aiSide: state.aiSide, difficulty: state.difficulty,
        names: state.names, pawnsPerSide: state.pawnsPerSide,
        roundsToWin: state.roundsToWin,
        opponent: settings.opponent, arena: settings.arena,
        cards: cards
      }));
    } catch (e) { /* private mode — the match simply cannot be paused */ }
  }

  function loadHalftime() {
    try {
      var raw = localStorage.getItem(HALFTIME);
      if (!raw) return null;
      var m = JSON.parse(raw);
      if (!m || m.v !== HALFTIME_V || m.rules !== rulesSignature(m)) {
        clearHalftime();
        return null;
      }
      return m;
    } catch (e) { return null; }
  }

  function clearHalftime() {
    try { localStorage.removeItem(HALFTIME); } catch (e) {}
  }

  /**
   * Football words, which Martin asked for and which do real work: nobody needs
   * "half time" explained, and everybody already knows you do not replay the
   * first half because you disliked the score.
   */
  function halftimeWords(scores, round, roundsToWin) {
    if (round === 1) {
      return { title: t('Half time'), go: t('Play the second half'),
               pause: t('Take halftime'), next: t('The second half') };
    }
    if (round === 2 && roundsToWin === 2 && scores.A === scores.B) {
      return { title: t('Full time — level'), go: t('Play extra time'),
               pause: t('Take a break'), next: t('Extra time') };
    }
    return { title: t('End of round {n}', { n: round }), go: t('Play round {n}', { n: round + 1 }),
             pause: t('Come back later'), next: t('Round {n}', { n: round + 1 }) };
  }

  /** Pick up a paused match. The slot is spent the instant this runs. */
  function resumeMatch(m) {
    state = E.createMatch({
      mode: m.mode, aiSide: m.aiSide, difficulty: m.difficulty,
      pawns: m.pawnsPerSide, roundsToWin: m.roundsToWin
    });
    if (m.names) state.names = m.names;
    state.scores = { A: m.scores.A, B: m.scores.B };
    state.roundHistory = m.roundHistory || [];
    state.actionLog = m.actionLog || [];
    state.round = m.round;
    state.startingPlayer = m.startingPlayer;
    // nextRound() advances the round, alternates who opens, clears the board and
    // stamps 'R' into the log — the identical boundary the live game crosses, so
    // a resumed match replays on the server exactly like an unbroken one.
    E.nextRound(state);

    cards = m.cards || {};
    ['A', 'B'].forEach(function (side) {
      if (cards[side] && !cards[side].moves) cards[side].moves = [];
    });
    clearHalftime();

    if (m.opponent && R.SOLDIERS[m.opponent]) settings.opponent = m.opponent;
    if (m.arena) settings.arena = m.arena;
    saveSettings();

    history = []; selected = null; staged = null; thinking = false;
    if (!view) view = R.build($('#board'), onPick);
    if (view.soldier.B !== settings.opponent) R.setSoldiers(view, { A: 'gold', B: settings.opponent });
    R.clearPrisoners(view);
    showScreen('screen-game');
    render();
    scheduleAI();
  }

  /** The card on the home screen offering the paused match back. */
  function renderResume() {
    var box = $('#home-resume');
    if (!box) return;
    var m = loadHalftime();
    if (!m) { box.hidden = true; box.innerHTML = ''; return; }
    var w = halftimeWords(m.scores, m.round, m.roundsToWin);
    var me = m.mode === 'ai' ? (m.aiSide === 'A' ? 'B' : 'A') : 'A';
    var foe = me === 'A' ? 'B' : 'A';
    box.hidden = false;
    box.innerHTML =
      '<div class="resume-head">' +
        '<span class="resume-title">' + w.title + '</span>' +
        '<span class="resume-score">' + m.scores[me] + ' – ' + m.scores[foe] + '</span>' +
      '</div>' +
      '<p class="resume-note">' + t('{next} starts on a fresh board, and the score is waiting.', { next: w.next }) + '</p>' +
      '<div class="resume-actions">' +
        '<button class="btn btn-sm btn-gold" id="btn-resume">' + w.go + '</button>' +
        '<button class="btn btn-sm btn-ghost" id="btn-forfeit">' + t('Give it up') + '</button>' +
      '</div>';
  }

  // tiny generated sounds — no audio files
  var audioCtx = null;
  function tone(freq, dur, type, gain) {
    if (!settings.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var osc = audioCtx.createOscillator(), g = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  var sfx = {
    place:   function () { tone(320, 0.12, 'triangle'); },
    select:  function () { tone(520, 0.07, 'sine', 0.04); },
    move:    function () { tone(400, 0.1, 'triangle'); },
    trio:    function () { tone(660, 0.16, 'sine', 0.07); setTimeout(function () { tone(880, 0.2, 'sine', 0.06); }, 110); },
    capture: function () { tone(180, 0.24, 'sawtooth', 0.05); },
    deny:    function () { tone(120, 0.16, 'square', 0.04); },
    win:     function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { setTimeout(function () { tone(f, 0.30, 'sine', 0.06); }, i * 120); }); },
    roundWin: function () { [659, 880].forEach(function (f, i) { setTimeout(function () { tone(f, 0.20, 'sine', 0.06); }, i * 110); }); },
    defeat:  function () { [330, 262, 196].forEach(function (f, i) { setTimeout(function () { tone(f, 0.34, 'triangle', 0.045); }, i * 150); }); }
  };

  function showScreen(id) {
    $all('.screen').forEach(function (s) { s.classList.toggle('active', s.id === id); });
    // Coming home after a match is exactly when the standings may have moved,
    // and exactly when the player cares.
    if (id === 'screen-home') { loadHomeBoard(); renderResume(); }
  }

  function humanSide() { return state.mode === 'ai' ? (state.aiSide === 'A' ? 'B' : 'A') : state.turn; }
  function isHumanTurn() {
    if (state.mode !== 'ai') return true;
    var mover = state.awaitingCapture || state.turn;
    return mover !== state.aiSide;
  }

  function flash(text, ms) {
    var p = $('#prompt-text');
    p.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(render, ms || 1400);
  }

  // --------------------------------------------------------------- view model

  function buildViewModel() {
    var vm = {
      board: state.board,
      legal: new Set(),
      forbidden: new Set(),
      capturable: new Set(),
      selected: selected,
      staged: staged ? (staged.type === 'move' ? staged.to : staged.node) : null,
      trios: state.activeTrios,      // standing — drawn quietly
      scored: state.scoredTrios,     // just formed — glows, a capture is due
      lastMove: state.lastMove[E.other(state.turn)] || null,
      stuck: new Set()
    };

    /* Soldiers with nowhere to go, marked for both sides.
     *
     * Kenneth lost a game on Master and only understood why afterwards: every
     * one of his soldiers was hemmed in, and losing by immobility is a real
     * way to lose here. Nothing on the board said so while it was happening.
     *
     * "Blocked" means every neighbouring intersection is occupied. That is
     * deliberately not the same as "has no legal move this turn" — a soldier
     * whose only exit is the square it just came from is barred for one turn
     * by the no-backtrack rule, and marking that would flicker on and off and
     * teach nobody anything. Being walled in is a fact about the position;
     * the backtrack ban is a fact about the moment.
     *
     * Shown for both armies on purpose. Seeing that you are strangling the
     * other side is as much of a read as seeing that you are being strangled. */
    if (state.phase === 'movement' && !state.roundOver && !state.matchOver) {
      for (var s = 0; s < G.NODE_COUNT; s++) {
        if (state.board[s] === null) continue;
        var free = G.adjacency[s].some(function (a) { return state.board[a] === null; });
        if (!free) vm.stuck.add(s);
      }
    }

    if (state.roundOver || state.matchOver || !isHumanTurn()) return vm;

    if (state.awaitingCapture) {
      E.capturableNodes(state, state.awaitingCapture).forEach(function (n) { vm.capturable.add(n); });
    } else if (state.phase === 'placement') {
      // Every free intersection is playable, so highlighting them all is noise.
      // Mark only the ones the no-trio rule closes off.
      var open = new Set(E.legalPlacements(state));
      for (var n = 0; n < G.NODE_COUNT; n++) {
        if (state.board[n] === null && !open.has(n)) vm.forbidden.add(n);
      }
    } else if (selected !== null) {
      E.legalMovesFrom(state, selected).forEach(function (n) { vm.legal.add(n); });
    } else {
      // nothing selected: highlight the soldiers that actually have somewhere to go
      E.allMoves(state, state.turn).forEach(function (m) { vm.legal.add(m.from); });
    }
    return vm;
  }

  // ------------------------------------------------------------------ actions

  function pushHistory() {
    history.push(E.clone(state));
    if (history.length > 240) history.shift();
  }

  function applyAction(action) {
    pushHistory();
    // judge the decision against every alternative BEFORE it is played
    var mover = state.awaitingCapture || state.turn;
    if (cards && cards[mover]) Gr.record(cards[mover], action, Gr.assess(state, action));
    var events = E.apply(state, action);
    handleEvents(events);
    selected = null;
    staged = null;
    render();
    scheduleAI();
    return events;
  }

  function handleEvents(events) {
    events.forEach(function (ev) {
      if (ev.type === 'place') sfx.place();
      if (ev.type === 'move') { sfx.move(); R.trail(view, ev.from, ev.to); }
      if (ev.type === 'trio') { sfx.trio(); if (cards && cards[ev.player]) cards[ev.player].trios++; }
      if (ev.type === 'capture') {
        sfx.capture();
        R.burst(view, ev.node, ev.player);
        // Leave a mark where he fell — Martin's idea. Coloured for the side
        // that lost the soldier, not the side that took him.
        R.prisonerMark(view, ev.node, ev.victim);
        if (cards && cards[ev.player]) cards[ev.player].captures++;
        if (cards && cards[ev.victim]) cards[ev.victim].lost++;
      }
      if (ev.type === 'round-over') setTimeout(showRoundResult, 620);
    });
  }

  function onPick(nodeId) {
    if (!state || state.roundOver || state.matchOver || thinking || !isHumanTurn()) return;

    // capture step
    if (state.awaitingCapture) {
      if (state.board[nodeId] !== E.other(state.awaitingCapture)) {
        if (state.board[nodeId]) flash(t('Take one of your opponent’s soldiers.'));
        return;
      }
      if (settings.confirm) {
        staged = { type: 'capture', node: nodeId };
        sfx.select();
        render();
      } else {
        applyAction({ type: 'capture', node: nodeId });
      }
      return;
    }

    // placement phase
    if (state.phase === 'placement') {
      if (state.board[nodeId] !== null) { flash(t('That intersection is taken.')); sfx.deny(); return; }
      if (E.placementFormsTrio(state.board, nodeId, state.turn) &&
          E.legalPlacements(state).indexOf(nodeId) === -1) {
        flash(t('No trios during placement — choose another intersection.'));
        sfx.deny();
        return;
      }
      applyAction({ type: 'place', node: nodeId });
      return;
    }

    // movement phase
    if (state.board[nodeId] === state.turn) {
      if (selected === nodeId) { selected = null; staged = null; }
      else {
        if (E.legalMovesFrom(state, nodeId).length === 0) {
          flash(t('That soldier has nowhere to go.'));
          sfx.deny();
          return;
        }
        selected = nodeId;
        staged = null;
        sfx.select();
      }
      render();
      return;
    }

    if (selected !== null && state.board[nodeId] === null) {
      if (E.legalMovesFrom(state, selected).indexOf(nodeId) === -1) {
        var adjacent = G.adjacency[selected].indexOf(nodeId) !== -1;
        flash(adjacent ? t('No back-and-forth — that undoes your last move.')
                       : t('Only one step, straight along a line.'));
        sfx.deny();
        return;
      }
      if (settings.confirm) {
        staged = { type: 'move', from: selected, to: nodeId };
        sfx.select();
        render();
      } else {
        applyAction({ type: 'move', from: selected, to: nodeId });
      }
      return;
    }

    if (state.board[nodeId] !== null) flash(t('That is not your soldier.'));
  }

  function confirmStaged() {
    if (!staged) return;
    applyAction(staged.type === 'move'
      ? { type: 'move', from: staged.from, to: staged.to }
      : { type: 'capture', node: staged.node });
  }

  function undo() {
    if (!history.length || thinking) return;
    if (state.mode === 'ai') {
      // step back past the AI's reply to the player's own turn
      var guard = 0;
      while (history.length && guard++ < 40) {
        state = history.pop();
        var mover = state.awaitingCapture || state.turn;
        if (mover !== state.aiSide && !state.roundOver && !state.matchOver) break;
      }
    } else {
      state = history.pop();
    }
    selected = null;
    staged = null;
    closeModal();
    render();
  }

  // --------------------------------------------------------------------- AI

  function scheduleAI() {
    if (!state || state.mode !== 'ai') return;
    if (state.roundOver || state.matchOver) return;
    var mover = state.awaitingCapture || state.turn;
    if (mover !== state.aiSide) return;

    thinking = true;
    render();
    // The search itself is near-instant, which made the AI feel like it was
    // slapping pieces down. Pace it so a move reads as considered.
    var base = state.phase === 'placement' ? 620 : 900;
    if (state.difficulty === 'hard') base += 260;      // the Master "thinks" longer
    if (state.awaitingCapture) base += 320;            // a capture deserves a beat
    var delay = base + Math.random() * 420;
    setTimeout(function () {
      if (!state || state.roundOver || state.matchOver) { thinking = false; render(); return; }
      var action = AI.chooseAction(state);
      thinking = false;
      if (!action) { render(); return; }
      pushHistory();
      var aiMover = state.awaitingCapture || state.turn;
      if (cards && cards[aiMover]) Gr.record(cards[aiMover], action, Gr.assess(state, action));
      handleEvents(E.apply(state, action));
      render();
      scheduleAI();
    }, delay);
  }

  // ----------------------------------------------------------------- rendering

  function playerName(side) {
    if (state.mode === 'ai' && side === state.aiSide) return t('Kwanza AI');
    return t(side === 'A' ? 'Gold' : R.SOLDIERS[settings.opponent].label);
  }

  function render() {
    if (!state) return;
    R.update(view, buildViewModel());

    $('#name-a').textContent = playerName('A');
    $('#name-b').textContent = playerName('B');
    $('#chip-a').style.background = R.chipStyle('gold');
    $('#chip-b').style.background = R.chipStyle(settings.opponent);
    $('#score-value').textContent = state.scores.A + ' – ' + state.scores.B;
    $('#score-round').textContent = state.roundsToWin === 1
      ? t('Quick match · one round')
      : t('Round {n} · best of 3', { n: state.round });

    var pawnsA = state.phase === 'placement'
      ? t('{n} to place', { n: state.toPlace.A })
      : t('{n} on board', { n: state.onBoard.A });
    var pawnsB = state.phase === 'placement'
      ? t('{n} to place', { n: state.toPlace.B })
      : t('{n} on board', { n: state.onBoard.B });
    $('#pawns-a').textContent = pawnsA;
    $('#pawns-b').textContent = pawnsB;

    var mover = state.awaitingCapture || state.turn;
    $('#side-a').classList.toggle('active-turn', mover === 'A' && !state.roundOver);
    $('#side-b').classList.toggle('active-turn', mover === 'B' && !state.roundOver);

    // prompt
    var prompt = $('#prompt');
    var tag = $('#prompt-tag');
    var text = $('#prompt-text');
    prompt.classList.remove('capture', 'thinking');

    if (state.matchOver) {
      tag.textContent = t('Match');
      text.textContent = t('{name} wins the match.', { name: playerName(state.matchWinner) });
    } else if (state.roundOver) {
      tag.textContent = t('Round');
      text.textContent = state.roundWinner
        ? t('{name} takes round {n}.', { name: playerName(state.roundWinner), n: state.round })
        : t('Round {n} is drawn.', { n: state.round });
    } else if (thinking && state.awaitingCapture) {
      // say plainly what is happening, rather than a bare "Thinking…"
      prompt.classList.add('capture');
      tag.textContent = t('Capture');
      text.textContent = t('Kwanza AI scored a trio — taking one of your soldiers.');
    } else if (thinking) {
      prompt.classList.add('thinking');
      tag.textContent = t('Kwanza AI');
      text.textContent = t('Thinking…');
    } else if (state.awaitingCapture) {
      prompt.classList.add('capture');
      tag.textContent = t('Capture');
      text.textContent = t('{name} scored — remove any enemy soldier.', { name: playerName(state.awaitingCapture) });
    } else if (state.phase === 'placement') {
      tag.textContent = t('Place');
      text.textContent = t('{name}: place a soldier ({n} left).', { name: playerName(state.turn), n: state.toPlace[state.turn] });
    } else {
      tag.textContent = t('Move');
      text.textContent = selected === null
        ? t('{name}: choose a soldier.', { name: playerName(state.turn) })
        : t('Step to a glowing intersection.');
    }

    renderCamps();
    pushToTv();

    $('#btn-undo').disabled = !history.length || thinking || state.matchOver;
    var confirmBtn = $('#btn-confirm');
    confirmBtn.hidden = !settings.confirm;
    confirmBtn.disabled = !staged;
  }

  /**
   * The prisoner camps. A soldier taken off the board turns up in the captor's
   * camp, on the captor's own side — so you can see at a glance who is winning
   * the exchange rather than counting soldiers on the board.
   */
  function renderCamps() {
    ['A', 'B'].forEach(function (side) {
      var foe = E.other(side);
      // prisoners this side holds = the enemy soldiers no longer on the board
      var taken = state.phase === 'placement'
        ? 0
        : Math.max(0, state.pawnsPerSide - state.onBoard[foe] - state.toPlace[foe]);
      var cells = $('#camp-cells-' + side.toLowerCase());
      var colour = foe === 'A' ? 'gold' : settings.opponent;

      while (cells.children.length > taken) cells.removeChild(cells.lastChild);
      while (cells.children.length < taken) {
        var dot = document.createElement('span');
        dot.className = 'camp-pawn new';
        dot.style.background = R.chipStyle(colour);
        cells.appendChild(dot);
      }
      $('#camp-label-' + side.toLowerCase()).textContent =
        t(taken === 1 ? '{name}: 1 prisoner' : '{name}: {n} prisoners', { name: playerName(side), n: taken });
    });
  }

  // -------------------------------------------------------------------- modals

  function openModal(html, actions, mood) {
    var body = $('#modal-body');
    var card = $('#modal-backdrop').querySelector('.modal');
    card.classList.remove('won', 'lost');
    if (mood) card.classList.add(mood);
    body.innerHTML = html;
    var bar = $('#modal-actions');
    bar.innerHTML = '';
    (actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'btn ' + (a.cls || 'btn-ghost');
      b.textContent = a.label;
      b.addEventListener('click', a.onClick);
      bar.appendChild(b);
    });
    $('#modal-backdrop').classList.add('open');
  }
  function closeModal() { $('#modal-backdrop').classList.remove('open'); }

  function showRoundResult() {
    // Whose victory is it, from the player's point of view? Against the AI that
    // is the human side; with two people on one phone somebody in the room won
    // either way, so it is always a celebration.
    var me = state.mode === 'ai' ? (state.aiSide === 'A' ? 'B' : 'A') : null;
    var winner = state.matchOver ? state.matchWinner : state.roundWinner;
    var playerWon = !me || winner === me;
    var mood = !winner ? null : (playerWon ? 'won' : 'lost');

    if (state.matchOver) {
      // Nothing left to come back to.
      clearHalftime();
      if (cards && cards[me || 'A']) {
        var card = Gr.summarise(cards[me || 'A']);
        Gr.commitMatch({
          won: winner === (me || 'A'), drawn: !winner, accuracy: card.accuracy,
          // already worked out to grade this match — passed on rather than recomputed
          decisions: card.decisions, best: Math.round(card.bestRate * card.decisions / 100),
          blunders: card.blunders, captures: card.captures, lostSoldiers: card.lost
        });
      }
      if (playerWon && winner) { sfx.win(); KZ.Celebrate.win(true); }
      else if (winner) { sfx.defeat(); KZ.Celebrate.defeat(); }
      renderScoreboard(mood);
      showScreen('screen-scoreboard');
      return;
    }

    if (winner && playerWon) { sfx.roundWin(); KZ.Celebrate.win(false); }
    else if (winner) { sfx.defeat(); KZ.Celebrate.defeat(); }

    var title = winner
      ? (playerWon && me ? t('You take round {n}', { n: state.round })
                         : t('{name} takes round {n}', { name: playerName(winner), n: state.round }))
      : t('Round {n} is drawn', { n: state.round });

    var grade = '';
    var side = me;
    if (side && cards[side] && cards[side].decisions >= 4) {
      var g = Gr.summarise(cards[side]);
      grade = '<div class="result-grade">' +
        t('Your play so far: <b>{acc}</b> accuracy', { acc: g.accuracyText }) + '</div>';
    }

    // The round is over and the score is now history, so write the slot before
    // anything else: closing the tab at this exact moment must be safe.
    saveHalftime();
    var words = halftimeWords(state.scores, state.round, state.roundsToWin);

    function playOn() {
      closeModal();
      KZ.Celebrate.stop();
      clearHalftime();          // the slot is spent the moment play resumes
      E.nextRound(state);
      R.clearPrisoners(view);
      history = [];
      selected = null; staged = null;
      render();
      scheduleAI();
    }

    openModal(
      '<div class="result-head">' +
        '<svg class="result-crest" id="round-crest" aria-hidden="true"></svg>' +
        '<div class="result-title">' + title + '</div>' +
        '<p class="result-reason">' + L.reason(state.roundReason) + '</p>' +
        '<div class="result-tally">' + state.scores.A + ' – ' + state.scores.B + '</div>' +
        grade +
        '<div class="result-break"><b>' + words.title + '.</b> ' +
          t('The score is kept. Come back in five minutes or five days — {next} starts on a fresh board.',
            { next: words.next.toLowerCase() }) + '</div>' +
      '</div>',
      [
        { label: words.go, cls: playerWon ? 'btn-gold' : 'btn-primary', onClick: playOn },
        { label: words.pause, onClick: function () {
            closeModal();
            KZ.Celebrate.stop();
            showScreen('screen-home');
          } }
      ],
      mood
    );
    R.crest($('#round-crest'));
  }

  function rulesHtml() {
    var n = settings.pawns;
    return '<div class="modal-body">' +
    '<h3>' + t('The board') + '</h3><ul>' +
    '<li>' + t('Three concentric squares — Territory, Strategy, Mastery.') + '</li>' +
    '<li>' + t('24 playable intersections, eight on each square.') + '</li>' +
    '<li>' + t('Four radial connectors join the squares at north, east, south and west.') + '</li>' +
    '<li>' + t('The centre is sacred and can never be played.') + '</li>' +
    '</ul>' +
    '<h3>' + t('Phase 1 — placement') + '</h3><ul>' +
    '<li>' + t('Each side has {n} soldiers, placed one at a time.', { n: n }) + '</li>' +
    '<li>' + t('One soldier per intersection.') + '</li>' +
    '<li>' + t('A placement that would complete a trio is not allowed — choose another intersection.') + '</li>' +
    '<li>' + t('Nothing scores in this phase.') + '</li>' +
    '</ul>' +
    '<h3>' + t('Phase 2 — movement') + '</h3><ul>' +
    '<li>' + t('Move one step along a line to an adjacent free intersection.') + '</li>' +
    '<li>' + t('Vertical and horizontal only. Never diagonal, never skipping.') + '</li>' +
    '<li>' + t('You may not immediately move back where you came from.') + '</li>' +
    '</ul>' +
    '<h3>' + t('Scoring and capture') + '</h3><ul>' +
    '<li>' + t('Three of your soldiers in a straight line is a trio. Diagonals never count.') + '</li>' +
    '<li>' + t('A trio lets you remove any one enemy soldier — including one standing inside a trio.') + '</li>' +
    '</ul>' +
    '<h3>' + t('Winning') + '</h3><ul>' +
    '<li>' + t('A round ends when a side is down to two soldiers — too few to ever form a trio again.') + '</li>' +
    '<li>' + t('It also ends if a side cannot move.') + '</li>' +
    '<li>' + (settings.roundsToWin === 1
      ? t('This is a quick match — one round decides it.')
      : t('The match is best of three.')) + '</li>' +
    '</ul></div>';
  }

  function showRules() {
    openModal('<h2>' + t('Rules of Kwanza Square') + '</h2>' + rulesHtml(),
      [{ label: t('Close'), cls: 'btn-gold', onClick: closeModal }]);
  }

  function confirmQuit() {
    openModal('<h2>' + t('Leave the match?') + '</h2><div class="modal-body"><p>' +
      t('The current match will be lost.') + '</p></div>', [
      { label: t('Stay'), onClick: closeModal },
      { label: t('Leave'), cls: 'btn-danger', onClick: function () { closeModal(); showScreen('screen-home'); } }
    ]);
  }

  // ---------------------------------------------------------------- scoreboard

  function gradeCardHtml(side, label) {
    var card = cards && cards[side];
    if (!card) return '';
    var s = Gr.summarise(card);
    if (!s.decisions) return '';
    return '' +
      '<div class="grade-block">' +
        '<div class="grade-head">' +
          '<div>' +
            '<div class="eyebrow">' + label + '</div>' +
            '<div class="grade-accuracy">' + s.accuracyText + '<span> ' + t('accuracy') + '</span></div>' +
          '</div>' +
        '</div>' +
        '<p class="grade-note">' + t(s.note) + '</p>' +
        '<div class="grade-stats">' +
          '<span><b>' + s.bestRate + '%</b>' + t('strongest move') + '</span>' +
          '<span><b>' + s.decisions + '</b>' + t('real decisions') + '</span>' +
          '<span><b>' + s.blunders + '</b>' + t('blunders') + '</span>' +
          '<span><b>' + s.trios + '</b>' + t('trios scored') + '</span>' +
          '<span><b>' + s.captures + '</b>' + t('prisoners taken') + '</span>' +
          '<span><b>' + s.lost + '</b>' + t('soldiers lost') + '</span>' +
        '</div>' +
      '</div>';
  }

  function recordHtml() {
    var rec = Gr.loadRecord();
    if (!rec.played) return '';
    var avg = Gr.averageAccuracy(rec);
    return '' +
      '<div class="grade-stats record-stats">' +
        '<span><b>' + rec.played + '</b>' + t('matches') + '</span>' +
        '<span><b>' + rec.won + '</b>' + t('won') + '</span>' +
        '<span><b>' + rec.lost + '</b>' + t('lost') + '</span>' +
        '<span><b>' + (avg === null ? '—' : Math.round(avg) + '%') + '</b>' + t('average') + '</span>' +
        '<span><b>' + (rec.bestAccuracy === null ? '—' : Math.round(rec.bestAccuracy) + '%') + '</b>' + t('best ever') + '</span>' +
        '<span><b>' + rec.bestStreak + '</b>' + t('best streak') + '</span>' +
      '</div>';
  }

  /**
   * How this player plays, drawn from every match they have finished.
   *
   * Shown after a match rather than on the home screen: it is a reading of how
   * somebody plays, and the moment just after playing is when that means
   * something. Until there is enough to say, it says how much is missing
   * instead of guessing.
   */
  /**
   * `rec` and `opts` are both optional: called with neither, this renders the
   * current device's own profile exactly as before. `opts.name` renders
   * somebody else's, read from the server rather than localStorage — same
   * function, same trait math, because a trait means the same thing either way.
   */
  function profileHtml(rec, opts) {
    opts = opts || {};
    var who = opts.name || null;
    var eyebrow = who ? t('{name}’s play', { name: escapeHtml(who) }) : t('Your play');
    var pronoun = who ? 'their' : 'your';

    var p = Gr.profile(rec);
    if (!p.ready) {
      if (!p.graded) {
        if (!opts.emptyText) return '';
        return '<div class="profile-block">' +
          '<div class="eyebrow">' + eyebrow + '</div>' +
          '<p class="grade-note">' + escapeHtml(opts.emptyText) + '</p></div>';
      }
      return '<div class="profile-block">' +
        '<div class="eyebrow">' + eyebrow + '</div>' +
        '<p class="grade-note">' + t('Still reading ' + pronoun + ' game — {n} more ranked match' +
          (p.matchesNeeded === 1 ? '' : 'es') + ' and this becomes a profile.', { n: p.matchesNeeded }) +
        '</p></div>';
    }

    var order = [
      ['precision',   t('Precision'),   t('chose the strongest move')],
      ['composure',   t('Composure'),   t('held up when it mattered')],
      ['dominance',   t('Dominance'),   t('exchanges that went ' + pronoun + ' way')],
      ['consistency', t('Consistency'), t('match to match')]
    ];

    var bars = order.map(function (row) {
      var v = Math.round(p.traits[row[0]]);
      return '<li class="trait">' +
        '<span class="trait-name">' + row[1] + '</span>' +
        '<span class="trait-bar"><i style="width:' + v + '%"></i></span>' +
        '<span class="trait-num">' + v + '%</span>' +
        '<span class="trait-why">' + row[2] + '</span>' +
      '</li>';
    }).join('');

    return '<div class="profile-block">' +
      '<div class="eyebrow">' + eyebrow + '</div>' +
      '<div class="profile-name">' + escapeHtml(t(p.archetype)) + '</div>' +
      '<p class="grade-note">' + escapeHtml(t(who ? p.noteThird : p.note)) + '</p>' +
      '<ul class="trait-list">' + bars + '</ul>' +
      '<p class="profile-basis">' + t('Read from {n} graded match' + (p.graded === 1 ? '' : 'es') +
        '. Nothing here is guessed — every number is something the game already worked out to score ' +
        pronoun + ' play.', { n: p.graded }) + '</p>' +
    '</div>';
  }

  /** A server profile row, reshaped into the record KZ.Grade.profile() expects. */
  function opponentRecord(row) {
    return {
      graded: Number(row && row.graded) || 0,
      decisions: Number(row && row.decisions) || 0,
      best: Number(row && row.best) || 0,
      blunders: Number(row && row.blunders) || 0,
      captures: Number(row && row.captures) || 0,
      lost_soldiers: Number(row && row.lost_soldiers) || 0,
      recent: (row && Array.isArray(row.recent)) ? row.recent.map(Number) : []
    };
  }

  /** Tap a name on a board to see how that player plays — read from the server, never localStorage. */
  function showOpponentProfile(handle, back) {
    if (!handle) return;
    var actions = [{ label: t('Close'), cls: 'btn-gold', onClick: closeModal }];
    if (back) actions.unshift({ label: t('Back'), onClick: back });
    openModal(
      '<h2>' + escapeHtml(handle) + '</h2><div class="modal-body" id="opponent-profile-body">' +
        '<p class="hint">' + t('Loading their play style…') + '</p></div>',
      actions
    );
    C.playerProfile(handle).then(function (row) {
      var body = $('#opponent-profile-body');
      if (!body) return;
      body.innerHTML = profileHtml(opponentRecord(row), {
        name: handle,
        emptyText: t('No ranked matches on record yet.')
      }) || '<p class="hint">' + t('No ranked matches on record yet.') + '</p>';
    }, function (err) {
      var body = $('#opponent-profile-body');
      if (!body) return;
      console.warn('opponent profile unavailable:', err);
      body.innerHTML = '<p class="hint">' + (
        err.status === 404 || /schema cache|does not exist/i.test(err.message || '')
          ? t('Play-style profiles are not open yet. They arrive shortly.')
          : t('Could not load their play style just now. Please try again in a moment.')
      ) + '</p>';
    });
  }

  // --------------------------------------------------------------- My Team
  //
  // Martin's idea: tap your own name and a second board opens with you and
  // everybody you invited, ranked on the same rule as the skill board. Beating
  // the people you brought in is a reason to bring in more of them.
  //
  // The database function behind it is still called my_circle(), which was the
  // working name. It is already applied in production, so renaming it would
  // cost a migration and buy nothing; only what a player reads has changed.
  //
  // Martin chose the name: "My Team", so that the personal board and the team
  // ranking he wants later share one word. It lives in one place either way.

  var CIRCLE_NAME = 'My Team';
  var CIRCLE_DAYS = 3;   // the KwanzaStars rule: three matches on three different days

  function isMine(handle) {
    var mine = C.handle();
    return !!(mine && handle && mine.toLowerCase() === String(handle).toLowerCase());
  }

  /** One line of the circle. Recruits also say whether they count as a star yet. */
  function circleRow(r) {
    var played = Number(r.matches) || 0;
    var status;
    if (r.is_me) status = t('You');
    else if (r.counted) status = t('★ Counts as your star');
    else if (!Number(r.days_played)) status = t('Invited — not played yet');
    // Three days played but no point means the rules held it back — most often
    // because they play on your own device, which never counts.
    else if (Number(r.days_played) >= CIRCLE_DAYS) status = t('Not counted as a star');
    else status = t('Joining — {n} of {total} days', { n: r.days_played, total: CIRCLE_DAYS });

    var ranked = r.rank !== null && r.rank !== undefined;
    return '<li class="lb-row circle-row' + (r.is_me ? ' me' : '') + '" data-handle="' +
        escapeHtml(r.handle) + '">' +
      '<span class="lb-rank">' + (ranked ? r.rank : '—') + '</span>' +
      '<span class="circle-who">' +
        '<span class="lb-handle">' + escapeHtml(r.handle) + '</span>' +
        '<span class="circle-status' + (r.counted && !r.is_me ? ' counted' : '') + '">' + status + '</span>' +
      '</span>' +
      '<span class="lb-rating">' + (ranked ? Number(r.rating).toFixed(2) : '—') + '</span>' +
      '<span class="lb-played">' + played + '</span>' +
    '</li>';
  }

  function circleHtml(rows, level) {
    var others = rows.filter(function (r) { return !r.is_me; });
    var unranked = rows.filter(function (r) { return r.rank === null || r.rank === undefined; });
    var intro = '<p class="hint">' + t('You and everyone you invited, ranked on the {level} board.', { level: levelName(level) }) +
      (others.length ? t(' Tap a name to see how they play.') : '') + '</p>';

    var list = '<div class="lb-head circle-head"><span>#</span><span>' + t('Player') + '</span>' +
      '<span>' + t('Rating') + '</span><span>' + t('Games') + '</span></div>' +
      '<ol class="lb-rows circle-rows">' + rows.map(circleRow).join('') + '</ol>';

    var foot = '';
    if (!others.length) {
      foot = '<p class="hint">' + t('Nobody has joined through your link yet. The moment ' +
        'somebody does, they appear here, and you can see which of you plays better.') + '</p>';
    } else if (unranked.length) {
      foot = '<p class="hint">' + t('A rating appears after three matches on this level, ' +
        'the same rule as the main board.') + '</p>';
    }
    return intro + list + foot;
  }

  function showMyCircle(level) {
    var mine = C.handle();
    if (!mine) return;
    level = level || homeLevel();
    var again = function () { showMyCircle(level); };

    openModal(
      '<h2>' + t(CIRCLE_NAME) + '</h2><div class="modal-body" id="circle-body">' +
        '<p class="hint">' + t('Loading your circle…') + '</p></div>',
      [
        { label: t('My invite link'), onClick: function () { closeModal(); openStars(); } },
        { label: t('Close'), cls: 'btn-gold', onClick: closeModal }
      ]
    );

    C.myCircle(mine, level).then(function (rows) {
      var body = $('#circle-body');
      if (!body) return;

      // No row at all means the server did not recognise this device as the
      // one that claimed the name — say so rather than showing an empty board.
      if (!rows.some(function (r) { return r.is_me; })) {
        body.innerHTML = '<p class="hint">' + t('{team} opens on the device you ' +
          'first played under this name, and once you have a ranked match on record.', { team: t(CIRCLE_NAME) }) + '</p>';
        return;
      }
      body.innerHTML = circleHtml(rows, level);
      body.onclick = function (ev) {
        var row = ev.target.closest('.circle-row');
        if (!row) return;
        var who = row.getAttribute('data-handle');
        if (isMine(who)) {
          openModal('<h2>' + escapeHtml(who) + '</h2><div class="modal-body">' +
            (profileHtml() || '<p class="hint">' + t('Play a few ranked matches and your play style appears here.') + '</p>') +
            '</div>', [
              { label: t('Back'), onClick: again },
              { label: t('Close'), cls: 'btn-gold', onClick: closeModal }
            ]);
        } else {
          showOpponentProfile(who, again);
        }
      };
    }, function (err) {
      var body = $('#circle-body');
      if (!body) return;
      console.warn('my team unavailable:', err);
      body.innerHTML = '<p class="hint">' + (
        err.status === 404 || /schema cache|does not exist/i.test(err.message || '')
          ? t('{team} is not open yet. It arrives shortly.', { team: t(CIRCLE_NAME) })
          : t('Could not load your circle just now. Please try again in a moment.')
      ) + '</p>';
    });
  }

  /**
   * Read the handle out of a clicked leaderboard row, whichever board it came
   * from. Your own name opens My Team; anybody else's opens their play style.
   */
  function handleFromRow(ev) {
    var row = ev.target.closest('.lb-row, .lb-you');
    if (!row || row.classList.contains('school-row')) return;
    var span = row.querySelector('.lb-handle');
    if (!span) return;
    var name = span.textContent;
    if (isMine(name)) {
      var fromStars = !!ev.currentTarget.closest('#screen-stars');
      showMyCircle(fromStars ? homeLevel() : lb.level);
    } else {
      showOpponentProfile(name);
    }
  }

  function renderScoreboard(mood) {
    lastMood = mood;
    var panel = $('#screen-scoreboard').querySelector('.panel');
    panel.classList.remove('won', 'lost');
    if (mood) panel.classList.add(mood);
    $('#final-line').textContent = state.matchWinner
      ? t('{name} wins the match', { name: playerName(state.matchWinner) })
      : t('Match complete');
    $('#final-score').textContent = state.scores.A + ' – ' + state.scores.B;
    var pills = $('#round-pills');
    pills.innerHTML = '';
    state.roundHistory.forEach(function (r) {
      var span = document.createElement('span');
      span.className = 'pill ' + (r.winner === 'A' ? 'win-a' : r.winner === 'B' ? 'win-b' : 'draw');
      span.textContent = t('R{n}', { n: r.round }) + ' · ' + (r.winner ? playerName(r.winner) : t('Draw'));
      span.title = L.reason(r.reason);
      pills.appendChild(span);
    });
    var log = $('#final-reasons');
    log.innerHTML = state.roundHistory.map(function (r) {
      return '<li>' + t('Round {n}', { n: r.round }) + ': ' + L.reason(r.reason) + '</li>';
    }).join('');
    R.emblem($('#final-emblem'));

    // How well you played, win or lose.
    var grades = '';
    if (state.mode === 'ai') {
      grades = gradeCardHtml(state.aiSide === 'A' ? 'B' : 'A', t('How you played'));
    } else {
      grades = gradeCardHtml('A', t('{name} — how they played', { name: playerName('A') })) +
               gradeCardHtml('B', t('{name} — how they played', { name: playerName('B') }));
    }
    $('#grade-panel').innerHTML = grades;
    $('#grade-panel').hidden = !grades;

    var rec = recordHtml();
    var prof = profileHtml();
    $('#record-panel').innerHTML = rec ? '<h2>' + t('Your record') + '</h2>' + rec + prof : '';
    $('#record-panel').hidden = !rec;

    // Only a ranked match against the AI can go on the board: two people on one
    // phone have no single player to credit, and a local match never leaves it.
    var rankable = settings.arena === 'global' && state.mode === 'ai' && state.matchOver;
    var panel = $('#submit-panel');
    panel.hidden = !rankable;
    if (rankable) {
      var btn = $('#btn-submit');
      btn.textContent = t('Submit result');
      btn.disabled = false;
      btn.onclick = submitMatch;
      $('#submit-hint').textContent = t('Your whole game is sent and replayed on the server, which works out the result for itself. Nothing is taken on trust.');
    }
  }

  // ------------------------------------------------------------------ tutorial

  var tutorialSteps = [
    {
      title: 'The three squares',
      text: 'Kwanza Square is played on three concentric squares — Territory, Strategy and Mastery — with eight intersections each. That is 24 playable points. The medallion at the heart of the board is sacred: no soldier ever stands there.',
      vm: function () { return { board: new Array(24).fill(null) }; }
    },
    {
      title: 'The four connectors',
      text: 'Four radial connectors join the squares at north, east, south and west. They are the only way to travel between rings, which makes those four midpoints the most valuable ground on the board.',
      vm: function () {
        var b = new Array(24).fill(null);
        b[9] = 'A';
        return { board: b, selected: 9, legal: new Set([1, 17, 8, 10]) };
      }
    },
    {
      title: 'Phase 1 — placement',
      text: 'Each side places {n} soldiers, one at a time, one per intersection. A placement that would complete a trio is refused — you must choose somewhere else. Nothing scores during placement.',
      vm: function () {
        var b = new Array(24).fill(null);
        b[0] = 'A'; b[1] = 'A'; b[8] = 'B'; b[3] = 'B'; b[16] = 'B'; b[5] = 'A';
        return { board: b, capturable: new Set([2]) };
      }
    },
    {
      title: 'Phase 2 — movement',
      text: 'Once all {n2} soldiers are down, you move one step along a line to an adjacent free point. Vertical and horizontal only — never diagonal, never skipping — and you may not immediately step back where you came from.',
      vm: function () {
        var b = new Array(24).fill(null);
        b[3] = 'A'; b[8] = 'B'; b[5] = 'B'; b[16] = 'A';
        return { board: b, selected: 3, legal: new Set([2, 4, 11]) };
      }
    },
    {
      title: 'Trios score',
      text: 'Three of your soldiers in a straight line is a trio. It may run along an edge of any square, or straight down a radial connector. A diagonal is never a trio.',
      vm: function () {
        var b = new Array(24).fill(null);
        b[8] = 'A'; b[9] = 'A'; b[10] = 'A'; b[17] = 'B'; b[20] = 'B';
        return { board: b, trios: [{ trio: G.trios.findIndex(function (t) { return t[0] === 8 && t[1] === 9 && t[2] === 10; }), player: 'A' }] };
      }
    },
    {
      title: 'Capture, and the match',
      text: 'Every trio you complete lets you remove one enemy soldier — any one you like, including a soldier standing inside a trio of its own. A round ends when a side is down to two soldiers, or cannot move. First to two rounds takes the match.',
      vm: function () {
        var b = new Array(24).fill(null);
        b[8] = 'A'; b[9] = 'A'; b[10] = 'A'; b[17] = 'B'; b[20] = 'B'; b[1] = 'B';
        return { board: b, capturable: new Set([17, 20, 1]) };
      }
    }
  ];

  var tutorialIndex = 0;
  var tutorialView = null;

  function renderTutorial() {
    var step = tutorialSteps[tutorialIndex];
    if (!tutorialView) tutorialView = R.build($('#tutorial-board'), null);
    if (tutorialView.soldier.B !== settings.opponent) {
      R.setSoldiers(tutorialView, { A: 'gold', B: settings.opponent });
    }
    var vm = step.vm();
    vm.board = vm.board || new Array(24).fill(null);
    R.update(tutorialView, vm);
    $('#tutorial-title').textContent = t(step.title);
    $('#tutorial-text').textContent = t(step.text, { n: settings.pawns, n2: settings.pawns * 2 });
    $('#tutorial-prev').disabled = tutorialIndex === 0;
    $('#tutorial-next').textContent = t(tutorialIndex === tutorialSteps.length - 1 ? 'Finish' : 'Next');
    var dots = $('#tutorial-dots');
    dots.innerHTML = '';
    tutorialSteps.forEach(function (_, i) {
      var d = document.createElement('span');
      d.className = 'dot' + (i === tutorialIndex ? ' on' : '');
      dots.appendChild(d);
    });
  }

  // ------------------------------------------------------ the big screen (TV)
  //
  // A web page cannot mirror a phone's screen by itself — that is an operating
  // system capability and no site is allowed to trigger it. What a page CAN do
  // is ask a nearby Cast device to open a copy of itself and then drive it.
  //
  // So the television runs the same page with ?tv=1, which turns it into a
  // display: no menus, no taps, just the board. Every move made on the phone is
  // pushed across. Where Presentation isn't supported (Safari, iOS) we explain
  // AirPlay or Smart View instead of pretending.

  var tvConnection = null;
  var tvView = null;

  function isTvReceiver() {
    return /[?&]tv=1/.test(location.search) ||
      !!(navigator.presentation && navigator.presentation.receiver);
  }

  function initTvReceiver() {
    showScreen('screen-tv');
    tvView = R.build($('#tv-board'), null);
    R.update(tvView, { board: new Array(24).fill(null) });
    // A seam so the display can be exercised without a Cast device in the room.
    KZ.TvDisplay = { paint: paintTv };

    if (navigator.presentation && navigator.presentation.receiver) {
      navigator.presentation.receiver.connectionList.then(function (list) {
        list.connections.forEach(listen);
        list.addEventListener('connectionavailable', function (ev) { listen(ev.connection); });
      });
    }
    function listen(conn) {
      conn.addEventListener('message', function (ev) {
        try { paintTv(JSON.parse(ev.data)); } catch (e) {}
      });
    }
  }

  function paintTv(m) {
    if (!tvView) return;
    if (tvView.soldier.B !== m.colour) R.setSoldiers(tvView, { A: 'gold', B: m.colour });
    R.update(tvView, {
      board: m.board, trios: m.trios, scored: m.scored, lastMove: m.lastMove
    });
    $('#tv-name-a').textContent = m.nameA;
    $('#tv-name-b').textContent = m.nameB;
    $('#tv-score').textContent = m.score;
    $('#tv-prompt').textContent = m.prompt;
    $('#tv-chip-a').style.background = R.chipStyle('gold');
    $('#tv-chip-b').style.background = R.chipStyle(m.colour);
  }

  /** Push the current position to the television, if one is connected. */
  function pushToTv() {
    if (!tvConnection || !state) return;
    try {
      tvConnection.send(JSON.stringify({
        board: state.board,
        trios: state.activeTrios,
        scored: state.scoredTrios,
        lastMove: state.lastMove[E.other(state.turn)] || null,
        colour: settings.opponent,
        nameA: playerName('A'),
        nameB: playerName('B'),
        score: state.scores.A + ' – ' + state.scores.B,
        prompt: $('#prompt-text').textContent
      }));
    } catch (e) { /* the set was switched off, or the connection dropped */ }
  }

  function connectTv() {
    if (!window.PresentationRequest) return castHelp();
    var url = location.pathname + (location.search ? location.search + '&' : '?') + 'tv=1';
    var request;
    try { request = new PresentationRequest([url]); } catch (e) { return castHelp(); }

    request.start().then(function (conn) {
      tvConnection = conn;
      conn.addEventListener('close', function () { tvConnection = null; });
      conn.addEventListener('terminate', function () { tvConnection = null; });
      conn.addEventListener('connect', pushToTv);
      setTimeout(pushToTv, 1200);
      openModal('<h2>' + t('Connected to the television') + '</h2><div class="modal-body">' +
        '<p>' + t('The board is on the big screen. Keep playing on this phone — every move appears there.') + '</p></div>',
        [{ label: t('Good'), cls: 'btn-gold', onClick: closeModal }]);
    }).catch(function () {
      castHelp();
    });
  }

  function castHelp() {
    openModal('<h2>' + t('Putting the game on your television') + '</h2><div class="modal-body">' +
      '<p>' + t('This phone can\'t hand the game to a TV by itself — only the phone\'s own screen-sharing can do that. It takes one step:') + '</p>' +
      '<h3>Android</h3><p>' + t('Swipe down and tap <strong>Smart View</strong> or <strong>Cast</strong>, then choose your television.') + '</p>' +
      '<h3>iPhone / iPad</h3><p>' + t('Swipe down and tap <strong>Screen Mirroring</strong>, then choose your Apple TV.') + '</p>' +
      '<h3>' + t('A smart TV with a web browser') + '</h3><p>' + t('Open <strong>kwanzasquare.com</strong> on the television itself and play from the sofa.') + '</p>' +
      '<p>' + t('Once mirroring is on, the board fills the screen on its own.') + '</p></div>',
      [{ label: t('Close'), cls: 'btn-gold', onClick: closeModal }]);
  }

  // ------------------------------------------------------------- leaderboard

  // board: 'players' or 'schools' · scope: everyone, or just the player's school
  var lb = { level: 'normal', period: 'all', board: 'players', scope: 'all' };

  // ---------------------------------------------------------------- schools
  //
  // School vs school, Martin's plan for the Côte d'Ivoire launch. Every player
  // belongs to one school, chosen with their name, and "Free agents" is there
  // for anyone who wants none. Each school has its own board, and schools rank
  // against each other on the average rating of their ranked players. The list
  // is KZ.SCHOOLS, written by build-schools.js.

  var FREE_AGENTS = 'free-agents';
  var schoolIndex = null;

  /** Lower case without accents, so "lycee" finds "Lycée". */
  function fold(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function schoolsList() {
    if (!schoolIndex) {
      schoolIndex = (KZ.SCHOOLS || []).map(function (r) {
        return { id: r[0], name: r[1], city: r[2], kind: r[3], key: fold(r[1] + ' ' + r[2]) };
      });
    }
    return schoolIndex;
  }

  function schoolById(id) {
    var list = schoolsList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function schoolName(id) {
    var s = schoolById(id);
    if (!s) return '';
    return s.kind === 'f' ? t('Free agents') : s.name;
  }

  /** Schools whose name or town holds every word typed. Universities come first. */
  function findSchools(query, max) {
    var words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
    if (!words.length) return [];
    var out = [], list = schoolsList();
    for (var i = 0; i < list.length && out.length < max; i++) {
      var s = list[i];
      if (s.kind === 'f') continue;
      if (words.every(function (w) { return s.key.indexOf(w) !== -1; })) out.push(s);
    }
    return out;
  }

  function formatDay(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString(L.lang() === 'fr' ? 'fr-FR' : 'en-GB',
      { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** The picker. Resolves to a school id, or null if the player backs out. */
  function pickSchool(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      function done(id) { closeModal(); resolve(id); }
      function option(s) {
        return '<li><button type="button" class="school-opt" data-school="' + escapeHtml(s.id) + '">' +
          '<span class="school-name">' + escapeHtml(s.kind === 'f' ? t('Free agents') : s.name) + '</span>' +
          (s.city ? '<span class="school-city">' + escapeHtml(s.city) + '</span>' : '') +
          (s.kind === 'f' ? '<span class="school-city">' + t('No school, or not a student') + '</span>' : '') +
        '</button></li>';
      }
      openModal(
        '<h2>' + t('Choose your school') + '</h2><div class="modal-body">' +
        '<p>' + t('Your matches count for your school too.') + '</p>' +
        '<input id="school-input" class="text-input" autocomplete="off" autocapitalize="off" spellcheck="false" ' +
          'placeholder="' + escapeHtml(t('School or town')) + '">' +
        '<ul class="school-results" id="school-results"></ul>' +
        '<p class="hint">' + t('You can change school three months after you sign up.') + '</p></div>',
        opts.required ? [] : [{ label: t('Cancel'), onClick: function () { done(null); } }]
      );
      var input = $('#school-input'), list = $('#school-results');
      function show() {
        var q = input.value.trim();
        var found = findSchools(q, 8);
        var html = found.map(option).join('');
        if (!q) html = '<li class="school-note">' + t('Type your school’s name, or its town.') + '</li>';
        else if (!found.length) html = '<li class="school-note">' + t('No school found. Try a shorter word, or the town.') + '</li>';
        list.innerHTML = html + option(schoolById(FREE_AGENTS));
      }
      input.addEventListener('input', show);
      list.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-school]');
        if (b) done(b.getAttribute('data-school'));
      });
      show();
      setTimeout(function () { if (input) input.focus(); }, 60);
    });
  }

  /** Choose or change the player's school, saying plainly if a change must wait. */
  function chooseSchool() {
    return pickSchool().then(function (id) {
      if (!id) return null;
      return C.setSchool(C.handle(), id).then(function (res) {
        if (res.status === 'too_soon') {
          openModal('<h2>' + t('Not yet') + '</h2><div class="modal-body"><p>' +
            t('You can change school from {date}.', { date: formatDay(res.changeableAt) }) + '</p></div>',
            [{ label: t('Close'), cls: 'btn-gold', onClick: closeModal }]);
          return null;
        }
        return id;
      }, function (err) {
        console.warn('school not saved:', err);
        openModal('<h2>' + t('Choose your school') + '</h2><div class="modal-body"><p>' +
          t('Could not save your school just now. Please try again in a moment.') + '</p></div>',
          [{ label: t('Close'), cls: 'btn-gold', onClick: closeModal }]);
        return null;
      });
    });
  }

  /** The line under the board buttons: your school, and the door to change it. */
  function renderSchoolLine() {
    var el = $('#lb-school-line');
    if (!el) return;
    if (!C.handle()) { el.hidden = true; return; }
    el.hidden = false;
    var mine = C.school();
    el.innerHTML = mine
      ? '<span>' + t('My school: <b>{name}</b>', { name: escapeHtml(schoolName(mine)) }) + '</span> ' +
        '<button class="btn btn-sm btn-ghost" id="btn-change-school">' + t('Change') + '</button>'
      : '<button class="btn btn-sm btn-gold" id="btn-change-school">' + t('Choose your school') + '</button>';
  }

  function syncLeaderboardTabs() {
    $all('[data-lb-level]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lbLevel === lb.level));
    });
    $all('[data-lb-period]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lbPeriod === lb.period));
    });
  }

  function levelName(level) {
    return t({ easy: 'Beginner', normal: 'Skilled', hard: 'Master' }[level] || level);
  }

  function loadLeaderboard() {
    syncLeaderboardTabs();
    var rows = $('#lb-rows'), state = $('#lb-state'), you = $('#lb-you');
    rows.innerHTML = '';
    you.hidden = true;
    state.hidden = false;
    state.textContent = t('Loading…');

    $('#screen-leaderboard').querySelectorAll('[data-board]').forEach(function (b) {
      var on = lb.board === 'schools' ? b.dataset.board === 'schools' : b.dataset.board === 'skill';
      b.setAttribute('aria-pressed', String(on));
    });
    var school = C.school();
    if (!school) lb.scope = 'all';
    $('#lb-scope').hidden = lb.board !== 'players' || !school;
    $all('[data-lb-scope]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lbScope === lb.scope));
    });
    renderSchoolLine();

    if (lb.board === 'schools') { loadSchoolsBoard(rows, state); return; }

    var mine = C.handle();
    var mySchoolOnly = lb.scope === 'school';
    var request = mySchoolOnly
      ? C.schoolBoard(school, lb.level, lb.period, 100)
      : C.leaderboard(lb.level, lb.period, 100);
    request.then(function (list) {
      if (!list || !list.length) {
        state.textContent = mySchoolOnly
          ? t('No one at your school has qualified yet. Three matches puts you on it.')
          : t('No one has qualified for this board yet. Three matches puts you on it.');
        return;
      }
      state.hidden = true;
      rows.innerHTML = list.map(function (r) {
        var isMe = mine && r.handle.toLowerCase() === mine.toLowerCase();
        return '<li class="lb-row' + (isMe ? ' me' : '') + '">' +
          '<span class="lb-rank">' + r.rank + '</span>' +
          '<span class="lb-handle">' + escapeHtml(r.handle) + '</span>' +
          '<span class="lb-rating">' + Number(r.rating).toFixed(2) + '</span>' +
          '<span class="lb-played">' + r.matches + '</span>' +
        '</li>';
      }).join('');

      // pin the player's own line, wherever they rank
      if (mine && !mySchoolOnly && !list.some(function (r) { return r.handle.toLowerCase() === mine.toLowerCase(); })) {
        return C.standing(mine, lb.level, lb.period).then(function (row) {
          if (!row) return;
          you.hidden = false;
          you.innerHTML = '<span class="lb-rank">' + row.rank + '</span>' +
            '<span class="lb-handle">' + escapeHtml(row.handle) + '</span>' +
            '<span class="lb-rating">' + Number(row.rating).toFixed(2) + '</span>' +
            '<span class="lb-played">' + row.matches + '</span>';
        });
      }
    }).catch(function (err) {
      // Never show a raw database error to a player — it is meaningless to them
      // and it leaks how the back end is built. Keep the detail in the console.
      console.warn('leaderboard request failed:', err);
      state.hidden = false;
      state.textContent = err.status === 404 || /schema cache|does not exist/i.test(err.message)
        ? t('The leaderboard is not open yet. It arrives shortly.')
        : t('Could not load the leaderboard just now. Please try again in a moment.');
    });
  }

  /** School vs school on skill: each school's ranked players, averaged. */
  function loadSchoolsBoard(rows, state) {
    var mine = C.school();
    C.schoolsBoard(lb.level, lb.period, 100).then(function (list) {
      if (!list || !list.length) {
        state.textContent = t('No school has a ranked player yet. Three matches puts you and your school on it.');
        return;
      }
      state.hidden = true;
      rows.innerHTML = list.map(function (r) {
        return '<li class="lb-row school-row' + (r.school_id === mine ? ' me' : '') + '">' +
          '<span class="lb-rank">' + r.rank + '</span>' +
          '<span class="lb-handle">' + escapeHtml(r.name) +
            (r.city ? '<small class="school-city">' + escapeHtml(r.city) + '</small>' : '') + '</span>' +
          '<span class="lb-rating">' + Number(r.rating).toFixed(2) + '</span>' +
          '<span class="lb-played">' + t(Number(r.players) === 1 ? '{n} player' : '{n} players', { n: r.players }) + '</span>' +
        '</li>';
      }).join('');
    }).catch(function (err) {
      console.warn('schools board unavailable:', err);
      state.hidden = false;
      state.textContent = err.status === 404 || /schema cache|does not exist/i.test(err.message || '')
        ? t('School vs school is not open yet. It arrives shortly.')
        : t('Could not load the leaderboard just now. Please try again in a moment.');
    });
  }

  // ------------------------------------------------------------ KwanzaStars
  //
  // The recruitment board. The database has counted all of this since the
  // migration went in; until now the game simply never showed it, which meant
  // no player could see the link they were meant to share and so no recruit
  // could ever be earned. This screen is the missing half.

  var STAR_NAMES = {
    bronze: 'Bronze', silver: 'Silver', gold: 'Gold',
    platinum: 'Platinum', diamond: 'Diamond'
  };

  function starLabel(level) {
    return t(level ? STAR_NAMES[level] + ' Star' : 'No star yet');
  }

  /** "3 recruits" / "1 recruit" — a board about people should count them properly. */
  function recruits(n) {
    return t(Number(n) === 1 ? '{n} recruit' : '{n} recruits', { n: n });
  }

  function renderInvite() {
    var box = $('#stars-invite');
    var mine = C.handle();

    // Without a claimed name there is no link to give, so say what to do about
    // it rather than showing an empty box.
    if (!mine) {
      box.innerHTML = '<h2>' + t('Your invite link') + '</h2>' +
        '<p class="hint">' + t('Your link is built from your name, so claim one first. ' +
        'It is the same name you appear under on the skill board.') + '</p>' +
        '<button class="btn btn-primary" id="btn-stars-claim">' + t('Choose your name') + '</button>';
      return;
    }

    var link = C.referralLink(mine);
    box.innerHTML = '<h2>' + t('Your invite link') + '</h2>' +
      '<p class="hint">' + t('Anyone who opens this and then plays three matches on ' +
      'three different days counts as one recruit.') + '</p>' +
      '<div class="stars-link"><code id="stars-link-text">' + escapeHtml(link) + '</code></div>' +
      '<button class="btn btn-sm" id="btn-stars-copy">' + t('Copy link') + '</button>';
  }

  function copyInvite() {
    var btn = $('#btn-stars-copy');
    var link = C.referralLink(C.handle());
    if (!btn || !link) return;

    var said = function (word) {
      btn.textContent = t(word);
      setTimeout(function () { if (btn) btn.textContent = t('Copy link'); }, 1800);
    };

    // Clipboard access is refused in plenty of ordinary situations — an
    // insecure origin, a browser that never had the API. Falling back to
    // selecting the text means the player can always still copy it by hand.
    var selectIt = function () {
      var node = $('#stars-link-text');
      if (!node) return;
      try {
        var range = document.createRange();
        range.selectNodeContents(node);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        said('Select and copy');
      } catch (e) { said('Copy it by hand'); }
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(function () { said('Copied'); }, selectIt);
    } else {
      selectIt();
    }
  }

  function renderMyStars(row) {
    var box = $('#stars-me');
    if (!row) { box.hidden = true; return; }
    box.hidden = false;

    var count = Number(row.recruits) || 0;
    var next = row.next_level
      ? '<p class="hint">' + t('{n} more to {level}.', { n: row.to_next, level: t(STAR_NAMES[row.next_level]) }) + '</p>'
      : '<p class="hint">' + t('Every star earned. Nothing above Diamond.') + '</p>';

    box.innerHTML = '<h2>' + starLabel(row.level) + '</h2>' +
      '<p class="stars-count">' + recruits(count) + '</p>' + next;
  }

  /** The three invitational conditions, as numbers rather than a yes or no. */
  function renderKit(row) {
    var box = $('#stars-kit');
    if (!row) { box.hidden = true; return; }
    box.hidden = false;

    var line = function (label, have, need, ok) {
      return '<li class="kit-row' + (ok ? ' ok' : '') + '">' +
        '<span class="kit-label">' + label + '</span>' +
        '<span class="kit-num">' + have + ' / ' + need + '</span></li>';
    };

    var rank = function (label, r, ok) {
      return '<li class="kit-row' + (ok ? ' ok' : '') + '">' +
        '<span class="kit-label">' + label + '</span>' +
        '<span class="kit-num">' + (Number(r) > 0 ? '#' + r : '—') + '</span></li>';
    };

    box.innerHTML = '<h2>' + t('Invitational') + '</h2>' +
      '<p class="hint">' + t('Three conditions, and you can see which one you are short on.') + '</p>' +
      '<ul class="kit-list">' +
        line(t('Days played this month'), row.days_played, row.days_required, row.active) +
        line(t('Matches played'), row.matches_played, row.matches_required, Number(row.matches_played) >= Number(row.matches_required)) +
        rank(t('Skill rank (top 50)'), row.skill_rank, row.skill_ok) +
        rank(t('KwanzaStars rank (top 50)'), row.social_rank, row.social_ok) +
      '</ul>';
  }

  var starsPeriod = 'all';

  function loadStars() {
    renderInvite();
    $all('[data-stars-period]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.starsPeriod === starsPeriod));
    });
    loadSchoolsStars();

    var rows = $('#stars-rows'), state = $('#stars-state'), you = $('#stars-you');
    rows.innerHTML = '';
    you.hidden = true;
    state.hidden = false;
    state.textContent = t('Loading…');

    var mine = C.handle();

    C.stars(starsPeriod, 100).then(function (list) {
      if (!list || !list.length) {
        state.textContent = t('Nobody has earned a recruit yet. The first link shared could put a name here.');
      } else {
        state.hidden = true;
        rows.innerHTML = list.map(function (r) {
          var isMe = mine && r.handle.toLowerCase() === mine.toLowerCase();
          return '<li class="lb-row' + (isMe ? ' me' : '') + '">' +
            '<span class="lb-rank">' + r.rank + '</span>' +
            '<span class="lb-handle">' + escapeHtml(r.handle) + '</span>' +
            '<span class="lb-rating">' + r.recruits + '</span>' +
            '<span class="lb-played">' + (r.level ? STAR_NAMES[r.level] : '') + '</span>' +
          '</li>';
        }).join('');
      }

      // A player with no recruits yet is exactly the one who needs to see how
      // the board works, so their own line is shown whether they rank or not.
      if (mine && (!list || !list.some(function (r) { return r.handle.toLowerCase() === mine.toLowerCase(); }))) {
        C.myStars(mine, starsPeriod).then(function (row) {
          if (!row) return;
          you.hidden = false;
          you.innerHTML = '<span class="lb-rank">' + (Number(row.rank) > 0 ? row.rank : '—') + '</span>' +
            '<span class="lb-handle">' + escapeHtml(row.handle) + '</span>' +
            '<span class="lb-rating">' + row.recruits + '</span>' +
            '<span class="lb-played">' + (row.level ? STAR_NAMES[row.level] : '') + '</span>';
        }, function () {});
      }
    }, function (err) {
      console.warn('stars board unavailable:', err);
      state.hidden = false;
      state.textContent = err.status === 404 || /schema cache|does not exist/i.test(err.message || '')
        ? t('KwanzaStars is not open yet. It arrives shortly.')
        : t('Could not load KwanzaStars just now. Please try again in a moment.');
    });

    if (mine) {
      C.myStars(mine, 'all').then(renderMyStars, function () { $('#stars-me').hidden = true; });
      C.kitStatus(mine, homeLevel()).then(renderKit, function () { $('#stars-kit').hidden = true; });
    } else {
      $('#stars-me').hidden = true;
      $('#stars-kit').hidden = true;
    }
  }

  /**
   * School vs school on recruitment: new players in the period as a share of
   * each school's students. It needs the Ministry's student numbers, so until
   * a school has one the panel stays out of sight rather than show guesses.
   */
  function loadSchoolsStars() {
    var box = $('#stars-schools');
    var mine = C.school();
    C.schoolsStars(starsPeriod, 50).then(function (list) {
      if (!list || !list.length) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = '<h2>' + t('School vs school') + '</h2>' +
        '<p class="hint">' + t('New players in this period, as a share of each school’s students.') + '</p>' +
        '<ol class="lb-rows">' + list.map(function (r) {
          return '<li class="lb-row school-row' + (r.school_id === mine ? ' me' : '') + '">' +
            '<span class="lb-rank">' + r.rank + '</span>' +
            '<span class="lb-handle">' + escapeHtml(r.name) +
              (r.city ? '<small class="school-city">' + escapeHtml(r.city) + '</small>' : '') + '</span>' +
            '<span class="lb-rating">' + Number(r.percent).toFixed(2) + '%</span>' +
            '<span class="lb-played">' + r.signups + ' / ' + r.students + '</span>' +
          '</li>';
        }).join('') + '</ol>';
    }, function () { box.hidden = true; });
  }

  function openStars() {
    showScreen('screen-stars');
    loadStars();
  }

  // ------------------------------------------------------ the board at home
  //
  // Stephan's idea, and the right one: seeing five real names is a far better
  // invitation than a button that merely says "Leaderboard". Five rows and four
  // periods is the most that stays calm above the fold on a phone; the full
  // board is one tap away for anyone who wants depth.

  var HOME_ROWS = 5;
  var homePeriod = 'all';
  var homeRequest = 0;

  // What the board looks like before anyone has earned a place on it.
  //
  // An empty leaderboard is a dead card, and hiding it entirely — which is what
  // it used to do — means the one screen meant to make people want a place on
  // it shows nothing at all. So it shows the shape of the thing instead.
  //
  // These names are dimmed and captioned as an example on every path that can
  // reach them. That is not decoration: a placeholder that could be mistaken
  // for a real standing would be a lie told to every new player, and it would
  // devalue the real names the moment they arrive.
  var EXAMPLE_ROWS = [
    { rank: 1, handle: 'Kwaku',  rating: 96.4 },
    { rank: 2, handle: 'Amina',  rating: 94.1 },
    { rank: 3, handle: 'Kofi',   rating: 91.7 },
    { rank: 4, handle: 'Nia',    rating: 88.3 },
    { rank: 5, handle: 'Zola',   rating: 86.9 }
  ];

  /**
   * The way onto the board.
   *
   * This was missing entirely, and the omission was invisible from the inside:
   * the machinery all worked, but the ONLY route to it was to notice the
   * Local/Global panel on the Play screen, switch it, finish a match, and then
   * be asked for a name at the very end. Local is the default, so a player who
   * simply pressed Play could never appear on the board and was never told why.
   *
   * So the card now says where the player stands and offers the name directly.
   * Claiming one also turns ranked play on — asking someone to pick a
   * leaderboard name and then quietly not ranking them would be absurd — and
   * the button says so before they tap it.
   */
  function renderHomeCta() {
    var el = $('#home-board-cta');
    if (!el) return;
    var mine = C.handle();

    if (!mine) {
      el.innerHTML = '<button class="btn btn-sm btn-gold" id="btn-claim-name">' + t('Choose your name') + '</button>' +
        '<span class="cta-note">' + t('and play ranked') + '</span>';
      return;
    }
    el.innerHTML = '<span class="cta-note">' + t('Playing as <b>{name}</b>. ', { name: escapeHtml(mine) }) +
      (settings.arena === 'global'
        ? t('Beat the Kwanza AI and submit the match.')
        : t('Ranked play is off — switch to Global when you press Play.')) +
      '</span>' +
      (C.school() ? '' : '<button class="btn btn-sm btn-gold" id="btn-pick-school">' + t('Choose your school') + '</button>');
  }

  function claimName() {
    askForHandle().then(function (name) {
      if (!name) return;
      // Claiming a leaderboard name IS the decision to be ranked.
      settings.arena = 'global';
      saveSettings();
      syncModeUI();
      renderHomeCta();
      loadHomeBoard();
    });
  }

  function showExample(note) {
    var card = $('#home-board');
    card.hidden = false;
    $('#home-board-you').hidden = true;
    $('#home-board-rows').innerHTML = EXAMPLE_ROWS.map(function (r) {
      return '<li class="hb-row ghost">' +
        '<span class="rk">' + r.rank + '</span>' +
        '<span class="hn">' + r.handle + '</span>' +
        '<span class="rt">' + r.rating.toFixed(2) + '</span>' +
      '</li>';
    }).join('');
    var el = $('#home-board-note');
    el.hidden = false;
    el.textContent = note;
  }

  function homeLevel() {
    return settings.difficulty || 'normal';
  }

  function syncHomeTabs() {
    $all('[data-home-period]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.homePeriod === homePeriod));
    });
  }

  function homeRow(r, mine) {
    var isMe = mine && r.handle.toLowerCase() === mine.toLowerCase();
    return '<li class="hb-row' + (isMe ? ' me' : '') + '">' +
      '<span class="rk">' + r.rank + '</span>' +
      '<span class="hn">' + escapeHtml(r.handle) + '</span>' +
      '<span class="rt">' + Number(r.rating).toFixed(2) + '</span>' +
    '</li>';
  }

  function loadHomeBoard() {
    var card = $('#home-board');
    if (!card) return;
    var rows = $('#home-board-rows'), you = $('#home-board-you');
    var seq = ++homeRequest;   // a slow tab must never overwrite a newer one

    syncHomeTabs();
    renderHomeCta();
    $('#home-board-title').textContent = t('Top players — {level}', { level: levelName(homeLevel()) });

    var mine = C.handle();
    C.leaderboard(homeLevel(), homePeriod, HOME_ROWS).then(function (list) {
      if (seq !== homeRequest) return;
      card.hidden = false;
      you.hidden = true;

      if (!list || !list.length) {
        showExample(t('Example — nobody has qualified' +
          (homePeriod === 'all' ? '' : ' in this stretch') +
          ' yet. Three ranked matches puts a real name here.'));
        return;
      }
      $('#home-board-note').hidden = true;
      rows.innerHTML = list.map(function (r) { return homeRow(r, mine); }).join('');

      // If the player is playing but is not in the five, show them where they
      // stand anyway. A leaderboard you cannot find yourself on is discouraging.
      if (mine && !list.some(function (r) { return r.handle.toLowerCase() === mine.toLowerCase(); })) {
        C.standing(mine, homeLevel(), homePeriod).then(function (row) {
          if (seq !== homeRequest || !row) return;
          you.hidden = false;
          you.innerHTML = '<span class="rk">' + row.rank + '</span>' +
            '<span class="hn">' + escapeHtml(row.handle) + '</span>' +
            '<span class="rt">' + Number(row.rating).toFixed(2) + '</span>';
        }, function () {});
      }
    }, function (err) {
      // A raw error on the home screen reads as a broken game, and hiding the
      // card reads as a game with no leaderboard. Show the shape of it, and say
      // plainly that these are not real standings.
      if (seq !== homeRequest) return;
      console.warn('home leaderboard unavailable:', err);
      showExample(t('Example — the live standings could not be reached just now.'));
    });
  }

  /** Reveal any period tab the database actually supports. */
  function revealSupportedPeriods() {
    C.periods().then(function (list) {
      list.forEach(function (p) {
        $all('[data-home-period="' + p + '"], [data-lb-period="' + p + '"], [data-stars-period="' + p + '"]').forEach(function (b) {
          b.hidden = false;
        });
      });
    }, function () {});
  }

  function escapeHtml(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // The handle rule, fetched from the database so the app and the server can
  // never disagree. Until it answers, the strict ASCII rule applies — a name
  // wrongly refused can be retyped, whereas a name wrongly accepted is only
  // discovered at submit, after three matches have been played.
  var STRICT_HANDLE = /^[A-Za-z0-9_]{3,16}$/;
  var handleRule = STRICT_HANDLE;
  var handleAllowsAccents = false;

  function loadHandleRule() {
    if (!C || !C.handlePattern) return;
    C.handlePattern().then(function (pattern) {
      try {
        handleRule = new RegExp(pattern);
        handleAllowsAccents = handleRule.test('Kouamé');
      } catch (e) {
        // A pattern this app cannot compile is not a reason to lock anyone out.
        handleRule = STRICT_HANDLE;
        handleAllowsAccents = false;
      }
    }, function () {});
  }

  function handleHint() {
    return handleAllowsAccents
      ? t('3 to 16 letters, numbers or underscores. Accents are welcome — Kouamé, Stéphane.')
      : t('3 to 16 letters, numbers or underscores.');
  }

  /** Ask for a name the first time someone submits. */
  function askForHandle() {
    return new Promise(function (resolve) {
      openModal(
        '<h2>' + t('Choose your name') + '</h2><div class="modal-body">' +
        '<p>' + t('This is the name that appears on the leaderboard. ') + handleHint() + '</p>' +
        '<input id="handle-input" class="text-input" maxlength="16" autocomplete="off" ' +
        'autocapitalize="off" spellcheck="false" placeholder="e.g. Abidjan_Ken">' +
        '<p class="hint" id="handle-note">' + t('No email, no password — the name is all we keep.') + '</p></div>',
        [
          { label: t('Cancel'), onClick: function () { closeModal(); resolve(null); } },
          { label: t('Claim it'), cls: 'btn-gold', onClick: function () {
            var input = $('#handle-input');
            var note = $('#handle-note');
            // NFC so that an accent typed as a combining character matches the
            // same name typed precomposed — identical on screen, and the server
            // normalises the same way before storing it.
            var name = (input.value || '').normalize('NFC').trim();
            if (!handleRule.test(name)) {
              note.textContent = handleHint();
              return;
            }
            note.textContent = t('Checking…');
            C.isHandleFree(name).then(function (free) {
              if (!free) { note.textContent = t('That name is taken. Try another.'); return; }
              C.setHandle(name);
              closeModal();
              if (C.school()) { resolve(name); return; }
              // Martin: the school is picked at sign-up. The player has no row
              // on the server yet, so the choice is kept on the device and goes
              // up with their first ranked match.
              pickSchool({ required: true }).then(function (id) {
                if (id) C.setSchool(null, id);
                resolve(name);
              });
            }).catch(function (e) { note.textContent = e.message; });
          } }
        ]
      );
      setTimeout(function () { var i = $('#handle-input'); if (i) i.focus(); }, 60);
    });
  }

  function submitMatch() {
    var btn = $('#btn-submit');
    var hint = $('#submit-hint');
    var me = state.mode === 'ai' ? (state.aiSide === 'A' ? 'B' : 'A') : 'A';

    Promise.resolve(C.handle() || askForHandle()).then(function (name) {
      if (!name) return;
      btn.disabled = true;
      hint.textContent = t('Sending the whole game for checking…');
      return C.submit(state, me, name).then(function (res) {
        if (res.duplicate) {
          hint.textContent = t('This match was already on the leaderboard.');
        } else {
          hint.textContent = t('Verified and recorded — {result}, {acc}% accuracy, {points} points.',
              { result: t(res.result), acc: res.accuracy, points: res.points }) +
            (res.standing ? t(' You are ranked {rank}.', { rank: res.standing.rank }) : '');
        }
        btn.textContent = t('View leaderboard');
        btn.disabled = false;
        btn.onclick = function () { showScreen('screen-leaderboard'); loadLeaderboard(); };
      });
    }).catch(function (err) {
      console.warn('submit failed:', err);
      // 4xx messages are written for players; anything else is ours to hide.
      hint.textContent = (err.status >= 400 && err.status < 500 && err.message)
        ? err.message
        : t('Could not reach the leaderboard just now. Your game is safe — try again shortly.');
      btn.disabled = false;
    });
  }

  // ---------------------------------------------------------------- match setup

  function startMatch() {
    // One slot per match: a new match ends whatever was paused.
    clearHalftime();
    state = E.createMatch({
      mode: settings.mode,
      aiSide: 'B',
      difficulty: settings.difficulty,
      pawns: settings.pawns,
      roundsToWin: settings.roundsToWin
    });
    history = [];
    selected = null;
    staged = null;
    thinking = false;
    // Grade the human side(s) only — judging the AI against itself costs time
    // and tells nobody anything.
    cards = {};
    if (settings.mode === 'ai') cards[state.aiSide === 'A' ? 'B' : 'A'] = Gr.newCard();
    else { cards.A = Gr.newCard(); cards.B = Gr.newCard(); }
    if (!view) view = R.build($('#board'), onPick);
    if (view.soldier.B !== settings.opponent) R.setSoldiers(view, { A: 'gold', B: settings.opponent });
    R.clearPrisoners(view);
    // Do NOT reset view.owners here: it is the record of what is actually drawn.
    // Clearing it would make the empty new board diff as "no change" and leave
    // the previous match's soldiers on screen. render() diffs it correctly.
    showScreen('screen-game');
    render();
    scheduleAI();
  }

  // ---------------------------------------------------------------------- wire

  var DIFFICULTY_HINT = {
    easy: 'Beginner never plays to trap you. It chases its own trios, blocks yours only half-heartedly, and makes ordinary mistakes.',
    normal: 'Skilled looks two moves ahead and will take a good block when it sees one — but it does not hunt for the strangle.',
    hard: 'Master looks four moves ahead and will deliberately close off your last free step to win on “cannot move”. Genuinely hard.'
  };

  function syncModeUI() {
    $all('[data-mode]').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(btn.dataset.mode === settings.mode));
    });
    $('#difficulty-block').hidden = settings.mode !== 'ai';
    $all('[data-difficulty]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.difficulty === settings.difficulty));
    });
    $('#difficulty-hint').textContent = t(DIFFICULTY_HINT[settings.difficulty] || '');

    $all('[data-opponent]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.opponent === settings.opponent));
      btn.querySelector('.dot').style.background = R.chipStyle(btn.dataset.opponent);
    });
    $('#prev-gold').style.background = R.chipStyle('gold');
    $('#prev-opp').style.background = R.chipStyle(settings.opponent);

    $all('[data-pawns]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.pawns) === settings.pawns));
    });
    $('#pawns-hint').textContent = t(PAWNS_HINT[settings.pawns] || '');

    $all('[data-arena]').forEach(function (b) {
      b.setAttribute('aria-checked', String(b.dataset.arena === settings.arena));
    });
    $('#arena-hint').textContent = settings.arena === 'global'
      ? (C.handle() ? t('Playing as {name}. Finished matches against the AI can be submitted.', { name: C.handle() })
                    : t('Pick your name on the home screen, or when you submit your first result.'))
      : t('Nothing is sent anywhere. You can switch to Global at any time.');

    $all('[data-rounds]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.rounds) === settings.roundsToWin));
    });
    $('#rounds-hint').textContent = settings.roundsToWin === 1
      ? t('One round decides the match — about 3 to 5 minutes. Best for a first game, or a short break.')
      : t('First to win two rounds, about 8 to 12 minutes. The full game.');
    $all('[data-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(!!settings[btn.dataset.toggle]));
    });
  }

  // A language switch rewrites whatever the game itself wrote on the screen in
  // front of the player; the page's fixed words are swapped by KZ.I18n.
  var lastMood;
  function relocalise() {
    var active = document.querySelector('.screen.active');
    var id = active && active.id;
    if (id === 'screen-home') { renderResume(); loadHomeBoard(); }
    else if (id === 'screen-mode') syncModeUI();
    else if (id === 'screen-tutorial') renderTutorial();
    else if (id === 'screen-game') render();
    else if (id === 'screen-scoreboard') renderScoreboard(lastMood);
    else if (id === 'screen-leaderboard') loadLeaderboard();
    else if (id === 'screen-stars') loadStars();
  }

  function init() {
    loadSettings();
    L.init($('#app'));
    $('#app').appendChild(L.makeSwitch('lang-fixed'));
    $('#screen-game .action-row').appendChild(L.makeSwitch('lang-inline'));
    L.onChange(relocalise);

    // On the television this page is a display, not a game. Nothing else runs.
    if (isTvReceiver()) { initTvReceiver(); return; }

    R.emblem($('#home-emblem'));

    // home
    $('#btn-play').addEventListener('click', function () { syncModeUI(); showScreen('screen-mode'); });
    $('#btn-tutorial').addEventListener('click', function () {
      tutorialIndex = 0; showScreen('screen-tutorial'); renderTutorial();
    });
    $('#btn-rules-home').addEventListener('click', showRules);
    $('#btn-tv').addEventListener('click', connectTv);
    function openLeaderboard() {
      lb.level = homeLevel();
      lb.period = homePeriod;
      lb.board = 'players';
      showScreen('screen-leaderboard');
      loadLeaderboard();
    }
    $('#btn-home-board-more').addEventListener('click', openLeaderboard);
    $('#home-board-cta').addEventListener('click', function (ev) {
      if (ev.target.closest('#btn-claim-name')) claimName();
      if (ev.target.closest('#btn-pick-school')) chooseSchool().then(renderHomeCta);
    });
    $('#home-board-rows').addEventListener('click', openLeaderboard);
    $('#home-resume').addEventListener('click', function (ev) {
      if (ev.target.closest('#btn-resume')) {
        var m = loadHalftime();
        if (m) resumeMatch(m);
        else renderResume();
      } else if (ev.target.closest('#btn-forfeit')) {
        openModal('<h2>' + t('Give up the match?') + '</h2><div class="modal-body"><p>' +
          t('The score is lost and nothing goes to the leaderboard.') + '</p></div>', [
          { label: t('Keep it'), onClick: closeModal },
          { label: t('Give it up'), cls: 'btn-danger', onClick: function () {
              closeModal(); clearHalftime(); renderResume();
            } }
        ]);
      }
    });
    $all('[data-home-period]').forEach(function (b) {
      b.addEventListener('click', function () {
        homePeriod = b.dataset.homePeriod;
        loadHomeBoard();
      });
    });
    revealSupportedPeriods();
    loadHandleRule();
    loadHomeBoard();
    renderResume();
    $('#btn-lb-back').addEventListener('click', function () { showScreen('screen-home'); });

    // The two boards, and the way between them.
    $all('[data-board]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.board === 'stars') { openStars(); return; }
        lb.board = b.dataset.board === 'schools' ? 'schools' : 'players';
        showScreen('screen-leaderboard');
        loadLeaderboard();
      });
    });
    $('#btn-stars-back').addEventListener('click', function () { showScreen('screen-home'); });
    $('#stars-invite').addEventListener('click', function (ev) {
      if (ev.target.closest('#btn-stars-copy')) copyInvite();
      if (ev.target.closest('#btn-stars-claim')) {
        askForHandle().then(function (name) { if (name) loadStars(); }, function () {});
      }
    });
    $all('[data-lb-level]').forEach(function (b) {
      b.addEventListener('click', function () { lb.level = b.dataset.lbLevel; loadLeaderboard(); });
    });
    $all('[data-lb-period]').forEach(function (b) {
      b.addEventListener('click', function () { lb.period = b.dataset.lbPeriod; loadLeaderboard(); });
    });
    $all('[data-lb-scope]').forEach(function (b) {
      b.addEventListener('click', function () { lb.scope = b.dataset.lbScope; loadLeaderboard(); });
    });
    $all('[data-stars-period]').forEach(function (b) {
      b.addEventListener('click', function () { starsPeriod = b.dataset.starsPeriod; loadStars(); });
    });
    $('#lb-school-line').addEventListener('click', function (ev) {
      if (ev.target.closest('#btn-change-school')) chooseSchool().then(loadLeaderboard);
    });

    // mode select
    $all('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings.mode = btn.dataset.mode; saveSettings(); syncModeUI();
      });
    });
    $all('[data-difficulty]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings.difficulty = btn.dataset.difficulty; saveSettings(); syncModeUI();
      });
    });
    $all('[data-pawns]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings.pawns = Number(btn.dataset.pawns);
        saveSettings(); syncModeUI();
      });
    });
    $all('[data-arena]').forEach(function (b) {
      b.addEventListener('click', function () {
        settings.arena = b.dataset.arena;
        saveSettings(); syncModeUI();
      });
    });
    $all('[data-rounds]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings.roundsToWin = Number(btn.dataset.rounds);
        saveSettings(); syncModeUI();
      });
    });
    $all('[data-opponent]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings.opponent = btn.dataset.opponent;
        saveSettings(); syncModeUI();
        // repaint a match already in progress so a colour can be judged live
        if (view && view.soldier.B !== settings.opponent) {
          R.setSoldiers(view, { A: 'gold', B: settings.opponent });
          if (state) render();
        }
      });
    });
    $all('[data-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settings[btn.dataset.toggle] = !settings[btn.dataset.toggle];
        saveSettings(); syncModeUI();
        if (state) render();
      });
    });
    $('#btn-start').addEventListener('click', function () {
      var paused = loadHalftime();
      if (!paused) { startMatch(); return; }
      var w = halftimeWords(paused.scores, paused.round, paused.roundsToWin);
      openModal('<h2>' + t('A match is waiting') + '</h2><div class="modal-body"><p>' +
        t('{title} at {a}–{b}. Starting a new match ends it, and nothing is submitted.',
          { title: w.title, a: paused.scores.A, b: paused.scores.B }) + '</p></div>', [
        { label: t('Keep it'), onClick: function () { closeModal(); showScreen('screen-home'); } },
        { label: t('Start a new match'), cls: 'btn-danger', onClick: function () { closeModal(); startMatch(); } }
      ]);
    });
    $('#btn-mode-back').addEventListener('click', function () { showScreen('screen-home'); });

    // tutorial
    $('#tutorial-prev').addEventListener('click', function () {
      if (tutorialIndex > 0) { tutorialIndex--; renderTutorial(); }
    });
    $('#tutorial-next').addEventListener('click', function () {
      if (tutorialIndex < tutorialSteps.length - 1) { tutorialIndex++; renderTutorial(); }
      else showScreen('screen-home');
    });
    $('#tutorial-exit').addEventListener('click', function () { showScreen('screen-home'); });

    // game
    $('#btn-undo').addEventListener('click', undo);
    $('#btn-confirm').addEventListener('click', confirmStaged);
    $('#btn-rules').addEventListener('click', showRules);
    $('#btn-quit').addEventListener('click', confirmQuit);

    // scoreboard
    $('#btn-rematch').addEventListener('click', startMatch);
    $('#btn-scoreboard-home').addEventListener('click', function () { showScreen('screen-home'); });

    $('#modal-backdrop').addEventListener('click', function (ev) {
      if (ev.target === ev.currentTarget) closeModal();
    });

    // Any name on a leaderboard opens that player's play-style profile;
    // your own name opens My Team.
    [$('#lb-rows'), $('#lb-you'), $('#stars-rows'), $('#stars-you')].forEach(function (el) {
      if (el) el.addEventListener('click', handleFromRow);
    });

    syncModeUI();
    showScreen('screen-home');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.KZ = window.KZ || {});
