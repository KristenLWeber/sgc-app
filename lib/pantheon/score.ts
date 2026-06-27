// lib/pantheon/score.ts
// SGC Pantheon Scoring Engine — v2.1
//
// Dimension ceilings (LOCKED):
//   Champion  = 500  · HARD CAP · no A+ bonuses
//   Pioneer   = 300  · soft cap · A+ allowed (raw > 300 possible)
//   Legend    = 300  · soft cap · A+ allowed
//   Advocate  = 300  · soft cap · A+ allowed
//   Sage      = 300  · soft cap · A+ allowed
//   Muse      = 300  · soft cap · A+ allowed
//   Total max = 2,000
//
// Panthelete gate: 1,875
// Breadth gate:   ≥ 4 dims where capped_score >= 20% of ceiling
//                 (Champion: 20% of 500 = 100 pts)
//                 (Others:   20% of 300 =  60 pts)
//
// Honor Roll (Phase 2 of scoreAllPlayers):
//   - total_score >= 1,250 OR
//   - Top N per sport by popularity tier OR
//   - Top 5 per dimension leaderboard

import { createClient } from "@/lib/supabase/server";

// ── Types ────────────────────────────────────────────────────

type Dimension = "Champion" | "Pioneer" | "Legend" | "Advocate" | "Sage" | "Muse";

const DIMENSION_CEILINGS: Record<Dimension, number> = {
  Champion: 500,
  Pioneer:  300,
  Legend:   300,
  Advocate: 300,
  Sage:     300,
  Muse:     300,
};

const HARD_CAP_DIMS: Dimension[] = ["Champion"];

const PANTHELETE_SCORE_GATE  = 1875;
const BREADTH_GATE_MIN_DIMS  = 4;
const HONOR_ROLL_SCORE_GATE  = 1250;

const HONOR_ROLL_MIN_BY_POPULARITY: Record<number, number> = {
  5: 10,
  4: 7,
  3: 5,
  2: 3,
  1: 2,
};

type ScoringMethod =
  | "fixed"
  | "olympic_tier"
  | "intl_tier"
  | "coaching_tenure"
  | "broadcast_tenure"
  | "fo_tenure"
  | "none";

type PlayerAchievement = {
  id: string;
  achievement_id: string;
  de_id: string;
  instance_number: number;
  year: number | null;
  context: string | null;
  opportunity_tier: "Single" | "Low" | "Med" | "High" | null;
  games_number: number | null;
  streak_id: string | null;
  previous_instance_id: string | null;
  achievement: {
    achievement_id: string;
    de_id: string;
    scoring_method: ScoringMethod;
    dimension: Dimension | null;
    is_pantheon: boolean;
    achievement_name: string;
    tier_code: string;
    category_code: string;
  };
};

type OlympicTierRow = {
  opportunity_tier: string;
  gold_1st: number;
  gold_2nd: number | null;
  gold_3rd: number | null;
  gold_4th_plus: number | null;
  silver_1st: number;
  silver_2nd: number | null;
  bronze_1st: number;
  bronze_2nd: number | null;
};

type IntlTierRow = OlympicTierRow & {
  soccer_wc_modifier: number;
};

type ScoringRuleRow = {
  achievement_id: string;
  instance_number: number;
  modifier_type: "fixed" | "b2b" | "bonus" | "cap";
  base_pts: number;
  modifier_value: number | null;
  cap_at: number | null;
};

type TenureTierRow = {
  tier_level: string;
  years_threshold: number;
  pts_at_milestone: number;
};

type DimensionScore = {
  dimension: Dimension;
  raw_score: number;
  capped_score: number;
  pct_ceiling: number;
  is_a_plus: boolean;
};

type PantheonResult = {
  player_id: string;
  dimension_scores: DimensionScore[];
  total_score: number;
  dominant_dimension: Dimension;
  dims_above_20pct: number;
  has_zero_dim: boolean;
  is_panthelete: boolean;
  champion_pct: number;
  pioneer_pct:  number;
  legend_pct:   number;
  advocate_pct: number;
  sage_pct:     number;
  muse_pct:     number;
};

// ── Reference table cache ────────────────────────────────────

type RefTables = {
  olympicTiers:   Map<string, OlympicTierRow>;
  intlTiers:      Map<string, IntlTierRow>;
  layer3:         Map<number, number>;
  scoringRules:   Map<string, ScoringRuleRow[]>;
  coachingTiers:  TenureTierRow[];
  broadcastTiers: TenureTierRow[];
  foTiers:        TenureTierRow[];
};

async function loadRefTables(supabase: ReturnType<typeof createClient>): Promise<RefTables> {
  const db = await supabase;

  const [
    { data: olympic },
    { data: intl },
    { data: layer3 },
    { data: rules },
    { data: coaching },
    { data: broadcast },
    { data: fo },
  ] = await Promise.all([
    db.from("pantheon_olympic_tier" as any).select("*"),
    db.from("pantheon_intl_tier" as any).select("*"),
    db.from("pantheon_layer3_multiplier" as any).select("games_number, multiplier"),
    db.from("pantheon_scoring_rule" as any).select("achievement_id, instance_number, modifier_type, base_pts, modifier_value, cap_at"),
    db.from("pantheon_coaching_tier" as any).select("tier_level, years_threshold, pts_at_milestone").order("tier_level").order("years_threshold"),
    db.from("pantheon_broadcast_tier" as any).select("tier_level, years_threshold, pts_at_milestone").order("tier_level").order("years_threshold"),
    db.from("pantheon_fo_tier" as any).select("tier_level, years_threshold, pts_at_milestone").order("tier_level").order("years_threshold"),
  ]);

  const olympicTiers = new Map<string, OlympicTierRow>(
    (olympic ?? []).map((r: any) => [r.opportunity_tier, r])
  );
  const intlTiers = new Map<string, IntlTierRow>(
    (intl ?? []).map((r: any) => [r.opportunity_tier, r])
  );
  const layer3Map = new Map<number, number>(
    (layer3 ?? []).map((r: any) => [r.games_number, Number(r.multiplier)])
  );

  const scoringRules = new Map<string, ScoringRuleRow[]>();
  for (const r of (rules ?? []) as any[]) {
    const key = String((r as any).achievement_id);
    if (!scoringRules.has(key)) scoringRules.set(key, []);
    scoringRules.get(key)!.push(r as ScoringRuleRow);
  }

  return {
    olympicTiers,
    intlTiers,
    layer3: layer3Map,
    scoringRules,
    coachingTiers:  (coaching  ?? []) as TenureTierRow[],
    broadcastTiers: (broadcast ?? []) as TenureTierRow[],
    foTiers:        (fo        ?? []) as TenureTierRow[],
  };
}

// ── Scoring helpers ──────────────────────────────────────────

function getLayer3(ref: RefTables, gamesNumber: number | null): number {
  if (!gamesNumber) return 1.0;
  return ref.layer3.get(gamesNumber) ?? ref.layer3.get(99) ?? 1.0;
}

function scoreFixed(ref: RefTables, pa: PlayerAchievement): number {
  const rules = ref.scoringRules.get(pa.achievement.achievement_id) ?? [];
  const baseRules = rules.filter((r) => r.modifier_type === "fixed");
  const rule =
    baseRules.find((r) => r.instance_number === pa.instance_number) ??
    baseRules.find((r) => r.instance_number === 99);
  if (!rule) return 0;
  let pts = Number(rule.base_pts ?? 0);

  if (rule.cap_at !== null && rule.cap_at !== undefined) {
    pts = Math.min(pts, Number(rule.cap_at));
  }
  if (rule.modifier_value !== null && rule.modifier_value !== undefined) {
    pts = pts * Number(rule.modifier_value);
  }
  if (pa.previous_instance_id) {
    const b2b =
      rules.find((r) => r.modifier_type === "b2b" && r.instance_number === pa.instance_number) ??
      rules.find((r) => r.modifier_type === "b2b" && r.instance_number === 99);
    if (b2b) pts += Number(b2b.base_pts ?? 0);
  }
  return pts;
}

function scoreOlympic(ref: RefTables, pa: PlayerAchievement, isIntl = false): number {
  if (!pa.opportunity_tier) return 0;

  const tierMap = isIntl ? ref.intlTiers : ref.olympicTiers;
  const tierRow = tierMap.get(pa.opportunity_tier);
  if (!tierRow) return 0;

  const name = pa.achievement.achievement_name.toLowerCase();
  const isGold   = name.includes("gold");
  const isSilver = name.includes("silver");
  const isBronze = name.includes("bronze");

  let layer2Pts = 0;
  if (isGold) {
    layer2Pts =
      pa.instance_number === 1 ? Number(tierRow.gold_1st ?? 0) :
      pa.instance_number === 2 ? Number(tierRow.gold_2nd ?? 0) :
      pa.instance_number === 3 ? Number(tierRow.gold_3rd ?? 0) :
      Number(tierRow.gold_4th_plus ?? 0);
    if (isIntl && pa.opportunity_tier === "Single") {
      const intlRow = tierRow as IntlTierRow;
      layer2Pts *= Number(intlRow.soccer_wc_modifier ?? 1.0);
    }
  } else if (isSilver) {
    layer2Pts = Number(tierRow.silver_1st ?? 0);
  } else if (isBronze) {
    layer2Pts = Number(tierRow.bronze_1st ?? 0);
  }

  const layer3 = getLayer3(ref, pa.games_number);
  let pts = layer2Pts * layer3;

  if (pa.previous_instance_id) pts += 6;
  return pts;
}

function scoreTenure(tierRows: TenureTierRow[], pa: PlayerAchievement): number {
  let years = pa.instance_number;
  let tierLevel = 1;

  if (pa.context) {
    const yearsMatch = pa.context.match(/YEARS:(\d+)/i);
    const tierMatch  = pa.context.match(/TIER:(\d+)/i);
    if (yearsMatch) years = parseInt(yearsMatch[1]);
    if (tierMatch)  tierLevel = parseInt(tierMatch[1]);
  }

  const TIER_ROMAN: Record<number, string> = { 1: "I", 2: "II", 3: "III" };
  const tierRoman = TIER_ROMAN[tierLevel] ?? "I";

  const relevantRows = tierRows.filter(
    (r) => r.tier_level === tierRoman && Number(r.years_threshold) <= years
  );
  return relevantRows.reduce((sum, r) => sum + Number(r.pts_at_milestone ?? 0), 0);
}

// ── Main scoring function ────────────────────────────────────

export async function calculatePantheonScore(
  playerId: string
): Promise<PantheonResult | null> {
  const supabase = createClient();
  const db = await supabase;

  const ref = await loadRefTables(supabase);

  const { data: paRowsRaw, error } = await db
    .from("player_achievement" as any)
    .select(`
      id,
      achievement_id,
      de_id,
      instance_number,
      year,
      context,
      opportunity_tier,
      games_number,
      streak_id,
      previous_instance_id,
      achievement:achievement_id (
        achievement_id,
        de_id,
        scoring_method,
        dimension,
        is_pantheon,
        achievement_name,
        tier_code,
        category_code
      )
    `)
    .eq("player_id", playerId);

  if (error) {
    console.error(`[score.ts] Failed to load achievements for ${playerId}:`, error);
    return null;
  }

  const achievements: PlayerAchievement[] = ((paRowsRaw ?? []) as any[])
    .filter((r: any) => r.achievement?.is_pantheon === true)
    .map((r: any) => r as PlayerAchievement);

  if (achievements.length === 0) {
    console.log(`[score.ts] No pantheon achievements for player ${playerId}`);
    return null;
  }

  // ── Score each achievement ───────────────────────────────
  const dimRawScores: Record<Dimension, number> = {
    Champion: 0, Pioneer: 0, Legend: 0, Advocate: 0, Sage: 0, Muse: 0,
  };

  for (const pa of achievements) {
    const method = pa.achievement.scoring_method as ScoringMethod;
    const dim    = pa.achievement.dimension as Dimension | null;
    if (!dim || method === "none") continue;

    let pts = 0;
    switch (method) {
      case "fixed":            pts = scoreFixed(ref, pa);               break;
      case "olympic_tier":     pts = scoreOlympic(ref, pa, false);      break;
      case "intl_tier":        pts = scoreOlympic(ref, pa, true);       break;
      case "coaching_tenure":  pts = scoreTenure(ref.coachingTiers, pa);  break;
      case "broadcast_tenure": pts = scoreTenure(ref.broadcastTiers, pa); break;
      case "fo_tenure":        pts = scoreTenure(ref.foTiers, pa);      break;
      default: pts = 0;
    }

    if (dim in dimRawScores) {
      dimRawScores[dim] += pts;
    }
  }

  // ── Apply ceilings ───────────────────────────────────────
  const dimensionScores: DimensionScore[] = (Object.keys(DIMENSION_CEILINGS) as Dimension[]).map(
    (dim) => {
      const ceiling   = Number(DIMENSION_CEILINGS[dim] ?? 0);
      const raw       = Number(dimRawScores[dim] ?? 0);
      const isHardCap = HARD_CAP_DIMS.includes(dim);
      const capped    = isHardCap ? Math.min(raw, ceiling) : raw;
      const isAPlus   = !isHardCap && raw > ceiling;
      const pctCeiling = ceiling > 0 ? (raw / ceiling) * 100 : 0;
      return {
        dimension:    dim,
        raw_score:    raw,
        capped_score: capped,
        pct_ceiling:  pctCeiling,
        is_a_plus:    isAPlus,
      };
    }
  );

  // ── Summary metrics ──────────────────────────────────────
  const totalScore = dimensionScores.reduce((s, d) => s + d.capped_score, 0);

  const dominant = dimensionScores.reduce((best, d) =>
    d.capped_score > best.capped_score ? d : best
  ).dimension;

  const dimsAbove20pct = dimensionScores.filter((d) => {
    const threshold = DIMENSION_CEILINGS[d.dimension] * 0.20;
    return d.capped_score >= threshold;
  }).length;

  const hasZeroDim = dimensionScores.some((d) => d.capped_score === 0);

  const isPanthelete =
    totalScore >= PANTHELETE_SCORE_GATE &&
    dimsAbove20pct >= BREADTH_GATE_MIN_DIMS &&
    !hasZeroDim;

  // ── Upsert pantheon_player_score ─────────────────────────
  const scoreUpserts = dimensionScores.map((d) => ({
    player_id:    playerId,
    dimension:    d.dimension,
    raw_score:    Number(d.raw_score    ?? 0),
    capped_score: Number(d.capped_score ?? 0),
    pct_ceiling:  Number(d.pct_ceiling  ?? 0),
    is_a_plus:    Boolean(d.is_a_plus   ?? false),
  }));

  const { error: scoreErr } = await (await supabase)
    .from("pantheon_player_score" as any)
    .upsert(scoreUpserts as any, { onConflict: "player_id,dimension" });

  if (scoreErr) {
    console.error(`[score.ts] Failed to upsert player_score for ${playerId}:`, scoreErr);
  }

  // ── Upsert pantheon_player_summary ───────────────────────
  function dimPct(dim: Dimension): number {
    const d = dimensionScores.find((ds) => ds.dimension === dim);
    return d ? Math.round(Number(d.pct_ceiling ?? 0)) : 0;
  }

  const summaryRow = {
    player_id:          playerId,
    total_score:        Math.round(Number(totalScore ?? 0)),
    dominant_dimension: dominant,
    champion_pct:       dimPct("Champion"),
    pioneer_pct:        dimPct("Pioneer"),
    legend_pct:         dimPct("Legend"),
    advocate_pct:       dimPct("Advocate"),
    sage_pct:           dimPct("Sage"),
    muse_pct:           dimPct("Muse"),
    dims_above_20pct:   dimsAbove20pct,
    has_zero_dim:       hasZeroDim,
    is_panthelete:      isPanthelete,
    // is_pan_honor_roll intentionally NOT set here —
    // Honor Roll classification runs in Phase 2 of scoreAllPlayers()
  };

  const { error: summaryErr } = await (await supabase)
    .from("pantheon_player_summary" as any)
    .upsert(summaryRow as any, { onConflict: "player_id" });

  if (summaryErr) {
    console.error(`[score.ts] Failed to upsert player_summary for ${playerId}:`, summaryErr);
  }

  const result: PantheonResult = {
    player_id:          playerId,
    dimension_scores:   dimensionScores,
    total_score:        Math.round(totalScore),
    dominant_dimension: dominant,
    dims_above_20pct:   dimsAbove20pct,
    has_zero_dim:       hasZeroDim,
    is_panthelete:      isPanthelete,
    champion_pct: dimPct("Champion"),
    pioneer_pct:  dimPct("Pioneer"),
    legend_pct:   dimPct("Legend"),
    advocate_pct: dimPct("Advocate"),
    sage_pct:     dimPct("Sage"),
    muse_pct:     dimPct("Muse"),
  };

  console.log(
    `[score.ts] ${playerId} scored: total=${result.total_score} ` +
    `dominant=${result.dominant_dimension} ` +
    `panthelete=${result.is_panthelete}`
  );

  return result;
}

// ── Score all players + Honor Roll classification ────────────

export async function scoreAllPlayers(): Promise<{
  processed: number;
  pantheletes: number;
  honorRoll: number;
  errors: number;
}> {
  const db = await createClient();

  // ── PHASE 1: Score all players ───────────────────────────
  const PAGE_SIZE = 1000;
  const allPlayerIds = new Set<string>();
  let from = 0;

  while (true) {
    const { data, error } = await db
      .from("player_achievement" as any)
      .select("player_id, achievement_id")
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error("[score.ts] Error fetching player_achievement page:", error);
      break;
    }

    const rows = (data ?? []) as any[];
    if (rows.length === 0) break;
    for (const r of rows) {
      if (r.player_id) allPlayerIds.add(r.player_id as string);
    }
    if (rows.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const playerIds = [...allPlayerIds];
  console.log(`[score.ts] Phase 1: Scoring ${playerIds.length} players...`);

  let processed = 0;
  let pantheletes = 0;
  let errors = 0;

  for (const playerId of playerIds) {
    try {
      const result = await calculatePantheonScore(playerId);
      if (result) {
        processed++;
        if (result.is_panthelete) pantheletes++;
      }
    } catch (err) {
      console.error(`[score.ts] Error scoring ${playerId}:`, err);
      errors++;
    }
  }

  console.log(`[score.ts] Phase 1 complete: ${processed} scored, ${pantheletes} Pantheletes, ${errors} errors`);

  // ── PHASE 2: Honor Roll classification ───────────────────
  // Reset all is_pan_honor_roll flags — clean slate each run
  const { error: resetErr } = await (db
    .from("pantheon_player_summary" as any) as any)
    .update({ is_pan_honor_roll: false })
    .eq("is_panthelete", false);

  if (resetErr) {
    console.error("[score.ts] Failed to reset honor roll flags:", resetErr);
  }

  // Fetch all non-Panthelete summaries with sport popularity
  const { data: summariesRaw, error: sumErr } = await db
    .from("pantheon_player_summary" as any)
    .select(`
      player_id,
      total_score,
      champion_pct, pioneer_pct, legend_pct,
      advocate_pct, sage_pct, muse_pct,
      player:player_id (
        sport:primary_sport_id ( sport_name, popularity )
      )
    `)
    .eq("is_panthelete", false);

  if (sumErr || !summariesRaw) {
    console.error("[score.ts] Failed to fetch summaries for Honor Roll classification:", sumErr);
    return { processed, pantheletes, honorRoll: 0, errors };
  }

  const summaries = (summariesRaw as any[]).map((s: any) => ({
    player_id:    s.player_id as string,
    total_score:  Number(s.total_score  ?? 0),
    sport_name:   (s.player as any)?.sport?.sport_name ?? null,
    popularity:   Number((s.player as any)?.sport?.popularity ?? 1),
    champion_pct: Number(s.champion_pct ?? 0),
    pioneer_pct:  Number(s.pioneer_pct  ?? 0),
    legend_pct:   Number(s.legend_pct   ?? 0),
    advocate_pct: Number(s.advocate_pct ?? 0),
    sage_pct:     Number(s.sage_pct     ?? 0),
    muse_pct:     Number(s.muse_pct     ?? 0),
  }));

  const honorRollIds = new Set<string>();

  // Rule 1: Hard score threshold
  for (const s of summaries) {
    if (s.total_score >= HONOR_ROLL_SCORE_GATE) {
      honorRollIds.add(s.player_id);
    }
  }

  // Rule 2: Sport popularity-tier minimums
  const bySport: Record<string, typeof summaries> = {};
  for (const s of summaries) {
    const key = s.sport_name ?? "__unknown__";
    if (!bySport[key]) bySport[key] = [];
    bySport[key].push(s);
  }

  for (const players of Object.values(bySport)) {
    const popularity = players[0]?.popularity ?? 1;
    const minCount   = HONOR_ROLL_MIN_BY_POPULARITY[popularity] ?? 2;
    const sorted     = [...players].sort((a, b) => b.total_score - a.total_score);
    for (const p of sorted.slice(0, minCount)) {
      honorRollIds.add(p.player_id);
    }
  }

  // Rule 3: Dimension leaderboard auto-elevation (top 5 per dimension)
  const DIM_PCT_KEYS = [
    "champion_pct", "pioneer_pct", "legend_pct",
    "advocate_pct", "sage_pct",    "muse_pct",
  ] as const;

  for (const dim of DIM_PCT_KEYS) {
    const top5 = [...summaries]
      .filter((s) => s[dim] > 0)
      .sort((a, b) => b[dim] - a[dim])
      .slice(0, 5);
    for (const p of top5) {
      honorRollIds.add(p.player_id);
    }
  }

  // Write Honor Roll flags in batches
  const honorRollArr = [...honorRollIds];
  console.log(`[score.ts] Phase 2: ${honorRollArr.length} Honor Roll players identified`);

  const BATCH_SIZE = 100;
  for (let i = 0; i < honorRollArr.length; i += BATCH_SIZE) {
    const batch = honorRollArr.slice(i, i + BATCH_SIZE);
    const { error: hrErr } = await (db
      .from("pantheon_player_summary" as any) as any)
      .update({ is_pan_honor_roll: true })
      .in("player_id", batch);

    if (hrErr) {
      console.error(`[score.ts] Failed to set honor roll batch ${Math.floor(i / BATCH_SIZE) + 1}:`, hrErr);
    }
  }

  console.log(
    `[score.ts] Complete: ${processed} scored · ${pantheletes} Pantheletes · ${honorRollArr.length} Honor Roll · ${errors} errors`
  );

  return { processed, pantheletes, honorRoll: honorRollArr.length, errors };
}