// Kwanza Square — submit a finished match to the leaderboard.
//
// The one rule: nothing the client says about the outcome is believed. The
// request carries the whole game as a list of actions; this replays it with the
// same engine the game uses, and the result, the grade and the points are all
// worked out here. A forged or impossible game is refused and never stored.
//
// The anon key that ships inside the game cannot write to any table — that is
// enforced by RLS with no policies. This function holds the service role and is
// the only way in.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { KZ } from "./_engine.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Latin letters with diacritics are allowed so people can use their own names —
// Kouamé, Stéphane, Aké. Deliberately NOT all Unicode: the leaderboard enforces
// uniqueness, so a handle is an identity, and "Kwaku" written with a Cyrillic а
// renders identically to the Latin one. Allowing every script would let somebody
// register a perfect visual copy of whoever is top of the board. U+00D7 and
// U+00F7 are skipped because they are the multiplication and division signs,
// which sit inside the Latin-1 letter block without being letters.
const HANDLE = /^[A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]{3,16}$/;

// Handles nobody should be able to claim.
const RESERVED = new Set([
  "admin", "administrator", "moderator", "mod", "root", "system", "support",
  "kwanza", "kwanzasquare", "official", "staff", "null", "undefined", "anonymous",
]);

const MAX_PER_HOUR = 40; // one device cannot flood the board

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

async function sha256(text: string) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The server-side key.
 *
 * This project uses the newer Supabase API keys (sb_publishable_… / sb_secret_…),
 * where the key reaches functions as SUPABASE_SECRET_KEY. Projects still on the
 * legacy JWT keys get SUPABASE_SERVICE_ROLE_KEY instead. Accept either, so the
 * function keeps working whichever scheme the project is on.
 */
function serverKey(): string | null {
  return Deno.env.get("SUPABASE_SECRET_KEY") ??
         Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
         null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // A boolean-only health check: which key names exist, never their values.
  // Without this, a misconfigured key is invisible from outside.
  if (req.method === "GET") {
    return json({
      ok: true,
      hasSecretKey: !!Deno.env.get("SUPABASE_SECRET_KEY"),
      hasServiceRoleKey: !!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
      hasUrl: !!Deno.env.get("SUPABASE_URL"),
      engine: typeof KZ?.Verify?.replay === "function" ? "loaded" : "missing",
    });
  }

  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "malformed request" }, 400);
  }

  // NFC first. "é" can arrive as one code point or as e plus a combining accent:
  // identical on screen, different strings, so without this both could be
  // claimed and the board would show two players with the same visible name.
  // This function is the only writer to `players`, so normalising here is the
  // single point that has to get it right.
  const handle = String(body?.handle ?? "").normalize("NFC").trim();
  const deviceId = String(body?.deviceId ?? "").trim();

  // Who invited this player, if anyone. Normalised the same way as a handle,
  // because that is what it is. A referrer that is missing, malformed, unknown
  // or the player themselves is simply ignored: a bad invite link must never
  // cost somebody the match they just finished.
  const ref = String(body?.ref ?? "").normalize("NFC").trim();
  const refValid = !!ref && HANDLE.test(ref) && ref.toLowerCase() !== handle.toLowerCase();
  // The school chosen with the name. Only its shape is checked here; the
  // foreign key decides whether it exists.
  const school = String(body?.school ?? "").trim();
  const schoolValid = /^[A-Za-z0-9_-]{2,40}$/.test(school);

  if (!HANDLE.test(handle)) {
    return json({ error: "A name must be 3–16 letters, numbers or underscores." }, 400);
  }
  if (RESERVED.has(handle.toLowerCase())) {
    return json({ error: "That name is reserved. Please choose another." }, 400);
  }
  if (deviceId.length < 8 || deviceId.length > 64) {
    return json({ error: "bad device id" }, 400);
  }

  // ---- re-prove the game ------------------------------------------------
  const verdict = KZ.Verify.replay({
    level: body?.level,
    pawns: Number(body?.pawns),
    roundsToWin: Number(body?.roundsToWin),
    humanSide: body?.humanSide,
    actionLog: body?.actionLog,
  });

  if (!verdict.ok) {
    // Deliberately vague to the client, precise in the logs.
    console.warn("rejected submission:", verdict.reason, "handle:", handle);
    return json({ error: "That game could not be verified.", reason: verdict.reason }, 422);
  }

  const key = serverKey();
  if (!key) {
    console.error("no server key in the environment");
    return json({ error: "The leaderboard is not configured yet.", stage: "config" }, 503);
  }
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    key,
    { auth: { persistSession: false } },
  );

  // ---- claim or confirm the handle --------------------------------------
  const { data: existing, error: lookupErr } = await db
    .from("players").select("id, device_id")
    .eq("handle_lower", handle.toLowerCase()).maybeSingle();

  if (lookupErr) {
    console.error("player lookup failed", lookupErr);
    return json({ error: "Could not reach the leaderboard. Try again shortly.", stage: "player-lookup", detail: lookupErr.message }, 503);
  }

  let playerId: string;
  if (existing) {
    if (existing.device_id !== deviceId) {
      return json({ error: "That name is already taken. Please choose another." }, 409);
    }
    playerId = existing.id;
    await db.from("players").update({ seen_at: new Date().toISOString() }).eq("id", playerId);
    // A player who chose a school before ever reaching the server, or before
    // schools existed, gets it recorded now. Only a first choice is made here:
    // `.is("school_id", null)` leaves an existing school alone, so a change
    // still goes through set_school and its three-month rule. Any error (no
    // such column yet, no such school) is ignored; the match matters more.
    if (schoolValid) {
      const { error: schoolErr } = await db.from("players")
        .update({ school_id: school, school_set_at: new Date().toISOString() })
        .eq("id", playerId).is("school_id", null);
      if (schoolErr) console.warn("school not recorded:", schoolErr.code, schoolErr.message);
    }
  } else {
    // A referrer is recorded once, here, and never afterwards — the database
    // enforces that with a trigger as well. Recording it at any later point
    // would mean a player could be re-attributed to whoever asked last.
    let referredBy: string | null = null;
    if (refValid) {
      const { data: referrer } = await db
        .from("players").select("id")
        .eq("handle_lower", ref.toLowerCase()).maybeSingle();
      referredBy = referrer?.id ?? null;
    }

    // Deploy order must not be able to break the game.
    //
    // This function and the migration that adds `referred_by` are shipped
    // separately, by different hands. If the function arrives first, every
    // insert here would name a column the database has never heard of, and
    // every newcomer's first match would fail — the worst possible moment to
    // fail somebody. So the column is treated as optional: if the database does
    // not have it yet, the player is still recorded, just without a recruiter.
    // The invite is not lost either, because it lives on their device and rides
    // along with every match until the day the column exists.
    let created: { id: string } | null = null;
    let insertErr: any = null;
    // The school is optional in the same way as the recruiter: an unknown
    // school (23503) or a database without schools yet (42703) records the
    // player without one rather than losing the match.
    const withSchool = schoolValid
      ? { handle, device_id: deviceId, referred_by: referredBy, school_id: school, school_set_at: new Date().toISOString() }
      : { handle, device_id: deviceId, referred_by: referredBy };
    ({ data: created, error: insertErr } = await db
      .from("players").insert(withSchool)
      .select("id").single());

    if (insertErr && schoolValid && (insertErr.code === "42703" || insertErr.code === "23503")) {
      console.warn("school not recorded on sign-up:", insertErr.code, insertErr.message);
      ({ data: created, error: insertErr } = await db
        .from("players").insert({ handle, device_id: deviceId, referred_by: referredBy })
        .select("id").single());
    }

    if (insertErr && insertErr.code === "42703") {
      console.warn("players.referred_by is not in the database yet; recording without it");
      ({ data: created, error: insertErr } = await db
        .from("players").insert({ handle, device_id: deviceId })
        .select("id").single());
    }
    if (insertErr) {
      // someone claimed it a moment ago
      if (insertErr.code === "23505") {
        return json({ error: "That name was just taken. Please choose another." }, 409);
      }
      console.error("player insert failed", insertErr);
      return json({ error: "Could not reach the leaderboard. Try again shortly.", stage: "player-insert", detail: insertErr.message }, 503);
    }
    playerId = created!.id;
  }

  // ---- rate limit per device --------------------------------------------
  const anHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db
    .from("matches").select("id", { count: "exact", head: true })
    .eq("player_id", playerId).gte("created_at", anHourAgo);
  if ((count ?? 0) >= MAX_PER_HOUR) {
    return json({ error: "That is a lot of games in an hour. Try again later." }, 429);
  }

  // ---- store it ----------------------------------------------------------
  const fingerprint = await sha256(
    [playerId, body.level, body.pawns, body.roundsToWin, (body.actionLog as string[]).join(",")].join("|"),
  );

  const matchRow = {
    player_id: playerId,
    level: body.level,
    pawns: Number(body.pawns),
    rounds_to_win: Number(body.roundsToWin),
    result: verdict.result,
    accuracy: verdict.accuracy,
    decisions: verdict.decisions,
    points: verdict.points,
    moves: body.actionLog,
    fingerprint,
  };

  // The play-style counters, and the same deploy-order concession as
  // `referred_by` above: this function and the migration that adds these
  // columns ship separately, so a match must still save without them if the
  // function arrives first.
  let { error: matchErr } = await db.from("matches").insert({
    ...matchRow,
    best: verdict.best,
    blunders: verdict.blunders,
    captures: verdict.captures,
    lost_soldiers: verdict.lostSoldiers,
  });

  if (matchErr && matchErr.code === "42703") {
    console.warn("matches profile columns are not in the database yet; storing without them");
    ({ error: matchErr } = await db.from("matches").insert(matchRow));
  }

  if (matchErr && matchErr.code !== "23505") {
    console.error("match insert failed", matchErr);
    return json({ error: "Could not save that game. Try again shortly.", stage: "match-insert", detail: matchErr.message }, 503);
  }
  const duplicate = matchErr?.code === "23505";

  // Now that a real, replayed match is on record, see whether this player has
  // finally earned their recruiter a point. The rule (three matches on three
  // different days, never on the recruiter's own device) lives in the database,
  // so it is applied identically no matter who calls. Returns true only on the
  // one call that actually awards the point, and a failure here must never turn
  // a saved match into an error.
  let recruitCredited = false;
  try {
    const { data: credited } = await db.rpc("credit_recruit", { p_player: playerId });
    recruitCredited = credited === true;
  } catch (e) {
    console.warn("credit_recruit failed", e);
  }

  // ---- where do they now stand? -----------------------------------------
  const { data: standing } = await db
    .rpc("my_standing", { p_handle: handle, p_level: body.level, p_period: "all" });

  return json({
    ok: true,
    duplicate,
    result: verdict.result,
    accuracy: verdict.accuracy,
    points: verdict.points,
    standing: standing?.[0] ?? null,
    recruitCredited,
  });
});
