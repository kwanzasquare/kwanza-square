/* Kwanza Square — talking to the leaderboard.
 *
 * The key below is the PUBLISHABLE key. It is meant to be readable by anyone
 * holding the game, and it grants nothing: the tables refuse it entirely (row
 * level security with no policies), and the only things it may call are three
 * read-only functions and the submit endpoint, which re-proves every game
 * before storing it. There is no secret in this file and there must never be.
 *
 * No SDK — plain fetch, so the game keeps its "no dependencies" promise.
 */
(function (KZ) {
  'use strict';

  var CONFIG = {
    url: 'https://ftnrcogoynentmvoolsi.supabase.co',
    key: 'sb_publishable_7Bt97jGxR838TH5Iivo9xQ_AcmsSdNB'
  };

  var STORE = 'kwanza-cloud';
  var TIMEOUT = 12000;

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {};
  }
  function save(patch) {
    var s = Object.assign(load(), patch);
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  /** A random id for this device. Not personal — it only guards handle claims. */
  function deviceId() {
    var s = load();
    if (s.deviceId) return s.deviceId;
    var id;
    try {
      id = crypto.randomUUID();
    } catch (e) {
      id = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
    save({ deviceId: id });
    return id;
  }

  function handle() { return load().handle || null; }

  /**
   * Who invited this player.
   *
   * Read from ?ref= on the very first visit that carries one, then kept. Two
   * rules, both deliberate:
   *
   * The first invite wins. Whoever actually brought somebody to the game keeps
   * the credit even if the newcomer later opens a different person's link.
   *
   * The parameter is wiped from the address bar as soon as it is stored. Left
   * there, the newcomer's own URL still says ?ref=someone-else, and the moment
   * they share "the game" with a friend they hand their recruit to the person
   * who recruited them. That is a quiet, permanent leak of other people's
   * points, and cleaning the URL costs one line.
   */
  function captureReferral() {
    var s = load();
    var found = null;
    try {
      var url = new URL(window.location.href);
      found = url.searchParams.get('ref');
      if (found) {
        url.searchParams.delete('ref');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch (e) { return s.ref || null; }

    if (found && !s.ref) { save({ ref: found.trim() }); return found.trim(); }
    return s.ref || null;
  }
  function referrer() { return load().ref || null; }

  /** The link a player shares. Their handle is the invite. */
  function referralLink(name) {
    var who = name || handle();
    if (!who) return null;
    return location.origin + location.pathname + '?ref=' + encodeURIComponent(who);
  }
  function setHandle(h) { save({ handle: h }); }

  // ------------------------------------------------------------- the school
  //
  // Chosen with the name and kept on the device, so it can ride along with the
  // first ranked match the way an invite does. Once the player exists on the
  // server, set_school is the only way to change it, and it holds the
  // three-month rule.

  function school() { return load().school || null; }

  /**
   * Choose or change school. Resolves to {status, changeableAt}:
   *   'ok'        saved, here and (if the player exists yet) on the server
   *   'too_soon'  the server refused a change; changeableAt says from when
   * A player the server has not met yet, or a database without schools yet,
   * keeps the choice on the device; it reaches the server with their match.
   */
  function setSchool(name, id) {
    if (!name) { save({ school: id }); return Promise.resolve({ status: 'ok' }); }
    return rpc('set_school', { p_handle: name, p_device_id: deviceId(), p_school: id }).then(function (rows) {
      var row = (rows && rows[0]) || {};
      if (row.status === 'too_soon') {
        if (row.school_id) save({ school: row.school_id });
        return { status: 'too_soon', changeableAt: row.changeable_at };
      }
      save({ school: id });
      return { status: 'ok', changeableAt: row.changeable_at || null };
    }, function (err) {
      if (err.status === 404 || /schema cache|does not exist/i.test(err.message || '')) {
        save({ school: id });
        return { status: 'ok' };
      }
      throw err;
    });
  }

  /** What the server holds for this player: their school and its change date. */
  function mySchool(name) {
    return rpc('my_school', { p_handle: name }).then(function (rows) { return (rows && rows[0]) || null; });
  }

  function schoolBoard(id, level, period, limit) {
    return rpc('school_leaderboard', { p_school: id, p_level: level, p_period: period || 'all', p_limit: limit || 100 });
  }

  function schoolsBoard(level, period, limit) {
    return rpc('schools_leaderboard', { p_level: level, p_period: period || 'all', p_limit: limit || 100 });
  }

  function schoolsStars(period, limit) {
    return rpc('schools_stars', { p_period: period || 'all', p_limit: limit || 100 });
  }
  function forget() {
    try { localStorage.removeItem(STORE); } catch (e) {}
  }

  function request(path, options) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT);
    return fetch(CONFIG.url + path, Object.assign({
      signal: controller.signal,
      headers: {
        apikey: CONFIG.key,
        Authorization: 'Bearer ' + CONFIG.key,
        'Content-Type': 'application/json'
      }
    }, options)).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return null; }).then(function (body) {
        if (!res.ok) {
          var err = new Error((body && (body.error || body.message)) || ('request failed (' + res.status + ')'));
          err.status = res.status;
          throw err;
        }
        return body;
      });
    }, function (e) {
      clearTimeout(timer);
      throw new Error(e.name === 'AbortError' ? 'The leaderboard did not answer. Check your connection.' : 'Could not reach the leaderboard.');
    });
  }

  function rpc(fn, args) {
    return request('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) });
  }

  // ------------------------------------------------------------------ public

  function isHandleFree(name) {
    return rpc('handle_available', { p_handle: name });
  }

  function leaderboard(level, period, limit) {
    return rpc('leaderboard', { p_level: level, p_period: period || 'all', p_limit: limit || 100 });
  }

  /**
   * Which periods the database actually understands.
   *
   * This matters more than it looks. period_start() falls back to all-time for
   * any period it does not recognise, so offering a tab the server has never
   * heard of would show all-time results under the wrong heading — wrong, and
   * wrong in a way nobody would notice. So the app asks first, and simply omits
   * any tab the server cannot honour. Older deployments lose a tab; none of
   * them lie. Asked once per session and cached.
   */
  var periodsPromise = null;
  function periods() {
    if (!periodsPromise) {
      periodsPromise = rpc('supported_periods').then(function (list) {
        return (list && list.length) ? list : FALLBACK_PERIODS;
      }, function () {
        // An old database has no such function. Fall back to what it has always
        // known, rather than to nothing.
        return FALLBACK_PERIODS;
      });
    }
    return periodsPromise;
  }
  var FALLBACK_PERIODS = ['week', 'month', 'year', 'all'];

  /**
   * The handle rule, as the database actually enforces it.
   *
   * The app used to carry its own copy of this pattern, which meant the two
   * could disagree — and the way they disagree matters: a name accepted here
   * but refused by the server is only discovered at submit, after the player
   * has finished three matches. So the rule is read from the one place that
   * enforces it. An older database has no such function and falls back to the
   * original ASCII pattern, which is exactly what it still enforces.
   */
  var FALLBACK_HANDLE = '^[A-Za-z0-9_]{3,16}$';
  var handlePatternPromise = null;
  function handlePattern() {
    if (!handlePatternPromise) {
      handlePatternPromise = rpc('handle_pattern').then(function (p) {
        return (typeof p === 'string' && p) ? p : FALLBACK_HANDLE;
      }, function () {
        return FALLBACK_HANDLE;
      });
    }
    return handlePatternPromise;
  }

  /** The recruitment board — Martin\'s KwanzaStars, the social ranking. */
  function stars(period, limit) {
    return rpc('stars_leaderboard', { p_period: period || 'all', p_limit: limit || 100 });
  }

  function myStars(name, period) {
    return rpc('my_stars', { p_handle: name, p_period: period || 'all' })
      .then(function (rows) { return (rows && rows[0]) || null; });
  }

  /** Where a player stands against the three invitational conditions. */
  function kitStatus(name, level) {
    return rpc('kit_status', { p_handle: name, p_level: level || 'normal' })
      .then(function (rows) { return (rows && rows[0]) || null; });
  }

  function standing(name, level, period) {
    return rpc('my_standing', { p_handle: name, p_level: level, p_period: period || 'all' })
      .then(function (rows) { return (rows && rows[0]) || null; });
  }

  /**
   * Somebody else's play-style raw material — the same counters KZ.Grade
   * already keeps for the current device, but summed across every match that
   * player has had verified on the server. Shaped so it can be handed straight
   * to KZ.Grade.profile() without a second copy of what a trait means.
   */
  function playerProfile(name) {
    return rpc('player_profile', { p_handle: name })
      .then(function (rows) { return (rows && rows[0]) || null; });
  }

  /**
   * My Circle — the player plus everybody they invited, ranked on one level.
   *
   * Sends this device's id along with the name: who invited whom is shown
   * nowhere else in the game, so only the device that claimed the name gets an
   * answer. Anyone else gets an empty list.
   */
  function myCircle(name, level) {
    return rpc('my_circle', { p_handle: name, p_device_id: deviceId(), p_level: level || 'normal' })
      .then(function (rows) { return rows || []; });
  }

  /**
   * Send a finished match. `state` is the engine's own state — the full action
   * log travels with it, and the server decides what actually happened.
   */
  function submit(state, humanSide, name) {
    return request('/functions/v1/submit', {
      method: 'POST',
      body: JSON.stringify({
        handle: name,
        deviceId: deviceId(),
        level: state.difficulty,
        pawns: state.pawnsPerSide,
        roundsToWin: state.roundsToWin,
        humanSide: humanSide,
        actionLog: state.actionLog,
        ref: referrer(),
        school: school()
      })
    });
  }

  KZ.Cloud = {
    CONFIG: CONFIG,
    deviceId: deviceId,
    handle: handle,
    setHandle: setHandle,
    forget: forget,
    isHandleFree: isHandleFree,
    leaderboard: leaderboard,
    periods: periods,
    handlePattern: handlePattern,
    standing: standing,
    playerProfile: playerProfile,
    myCircle: myCircle,
    submit: submit,
    captureReferral: captureReferral,
    referrer: referrer,
    referralLink: referralLink,
    stars: stars,
    myStars: myStars,
    kitStatus: kitStatus,
    school: school,
    setSchool: setSchool,
    mySchool: mySchool,
    schoolBoard: schoolBoard,
    schoolsBoard: schoolsBoard,
    schoolsStars: schoolsStars
  };

  // Catch the invite before anything else has a chance to rewrite the URL.
  try { captureReferral(); } catch (e) {}
})(window.KZ = window.KZ || {});
