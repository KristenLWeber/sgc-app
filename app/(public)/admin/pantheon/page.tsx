// app/(public)/admin/pantheon/page.tsx
// Temporary admin page to trigger Pantheon scoring engine
// Remove or protect this page after calibration is complete

"use client";

import { useState } from "react";

const BENCHMARK_PLAYERS = [
  { de_id: "PLAY000491", name: "Jean Faut",               sport: "Baseball" },
  { de_id: "PLAY000371", name: "Dorothy Kamenshek",       sport: "Baseball" },
  { de_id: "PLAY000024", name: "Sue Bird",                sport: "Basketball" },
  { de_id: "PLAY000020", name: "Tamika Catchings",        sport: "Basketball" },
  { de_id: "PLAY000013", name: "Cynthia Cooper",          sport: "Basketball" },
  { de_id: "PLAY000005", name: "Lisa Leslie",             sport: "Basketball" },
  { de_id: "PLAY000085", name: "Ann Meyers",              sport: "Basketball" },
  { de_id: "PLAY000094", name: "Pat Summitt",             sport: "Basketball" },
  { de_id: "PLAY000377", name: "Misty May-Treanor",       sport: "Beach Volleyball" },
  { de_id: "PLAY000728", name: "Kerri Walsh Jennings",    sport: "Beach Volleyball" },
  { de_id: "PLAY000444", name: "Mariel Zagunis",          sport: "Fencing" },
  { de_id: "PLAY000496", name: "Peggy Fleming",           sport: "Figure Skating" },
  { de_id: "PLAY000606", name: "Michelle Kwan",           sport: "Figure Skating" },
  { de_id: "PLAY000341", name: "Babe Didrikson Zaharias", sport: "Golf" },
  { de_id: "PLAY000696", name: "Annika Sorenstam",        sport: "Golf" },
  { de_id: "PLAY000468", name: "Simone Biles",            sport: "Gymnastics" },
  { de_id: "PLAY000637", name: "Shannon Miller",          sport: "Gymnastics" },
  { de_id: "PLAY000651", name: "Mary Lou Retton",         sport: "Gymnastics" },
  { de_id: "PLAY000556", name: "Cammi Granato",           sport: "Hockey" },
  { de_id: "PLAY000596", name: "Hilary Knight",           sport: "Hockey" },
  { de_id: "PLAY000453", name: "Kelly Amonte Hiller",     sport: "Lacrosse" },
  { de_id: "PLAY000437", name: "Kayla Harrison",          sport: "Martial Arts" },
  { de_id: "PLAY000429", name: "Amanda Nunes",            sport: "MMA" },
  { de_id: "PLAY000397", name: "Shirley Muldowney",       sport: "Racing" },
  { de_id: "PLAY000625", name: "Ilona Maher",             sport: "Rugby" },
  { de_id: "PLAY000434", name: "Kim Rhode",               sport: "Shooting" },
  { de_id: "PLAY000589", name: "Chloe Kim",               sport: "Skiing & Snowboarding" },
  { de_id: "PLAY000684", name: "Mikaela Shiffrin",        sport: "Skiing & Snowboarding" },
  { de_id: "PLAY000635", name: "Elana Meyers Taylor",     sport: "Sliding Sports" },
  { de_id: "PLAY000533", name: "Brandi Chastain",         sport: "Soccer" },
  { de_id: "PLAY000566", name: "Mia Hamm",                sport: "Soccer" },
  { de_id: "PLAY000694", name: "Hope Solo",               sport: "Soccer" },
  { de_id: "PLAY000494", name: "Lisa Fernandez",          sport: "Softball" },
  { de_id: "PLAY000410", name: "Cat Osterman",            sport: "Softball" },
  { de_id: "PLAY000523", name: "Bonnie Blair",            sport: "Speed Skating" },
  { de_id: "PLAY000745", name: "Sheila Young",            sport: "Speed Skating" },
  { de_id: "PLAY000336", name: "Donna de Varona",         sport: "Swimming & Diving" },
  { de_id: "PLAY000353", name: "Janet Evans",             sport: "Swimming & Diving" },
  { de_id: "PLAY000612", name: "Katie Ledecky",           sport: "Swimming & Diving" },
  { de_id: "PLAY000550", name: "Althea Gibson",           sport: "Tennis" },
  { de_id: "PLAY000592", name: "Billie Jean King",        sport: "Tennis" },
  { de_id: "PLAY000399", name: "Martina Navratilova",     sport: "Tennis" },
  { de_id: "PLAY000737", name: "Serena Williams",         sport: "Tennis" },
  { de_id: "PLAY000464", name: "Joan Benoit Samuelson",   sport: "Track & Field" },
  { de_id: "PLAY000559", name: "Florence Griffith Joyner",sport: "Track & Field" },
  { de_id: "PLAY000369", name: "Jackie Joyner-Kersee",   sport: "Track & Field" },
  { de_id: "PLAY000471", name: "Wilma Rudolph",           sport: "Track & Field" },
  { de_id: "PLAY000358", name: "Flo Hyman",               sport: "Volleyball" },
  { de_id: "PLAY000440", name: "Brenda Villa",            sport: "Water Polo" },
  { de_id: "PLAY000428", name: "Ronda Rousey",            sport: "WWE" },
];

// Group by sport for display
const SPORTS_ORDER = [
  "Baseball","Basketball","Beach Volleyball","Fencing","Figure Skating",
  "Golf","Gymnastics","Hockey","Lacrosse","Martial Arts","MMA","Racing",
  "Rugby","Shooting","Skiing & Snowboarding","Sliding Sports","Soccer",
  "Softball","Speed Skating","Swimming & Diving","Tennis","Track & Field",
  "Volleyball","Water Polo","WWE",
];

const DIM_COLORS: Record<string, string> = {
  Champion: "#B5333E",
  Pioneer:  "#1A7A6D",
  Legend:   "#6B3A7A",
  Advocate: "#B57A14",
  Sage:     "#3A4A8B",
  Muse:     "#D4622A",
};

export default function PantheonAdminPage() {
  const [results, setResults]     = useState<Record<string, any>>({});
  const [loading, setLoading]     = useState<string | null>(null);
  const [allLoading, setAllLoading] = useState(false);

  async function scoreOne(deId: string) {
    setLoading(deId);
    try {
      const res  = await fetch(`/api/pantheon/score?player=${deId}`, { method: "POST" });
      const data = await res.json();
      setResults((prev) => ({ ...prev, [deId]: data }));
    } catch (err) {
      setResults((prev) => ({ ...prev, [deId]: { error: String(err) } }));
    } finally {
      setLoading(null);
    }
  }

  async function scoreAll() {
    setAllLoading(true);
    try {
      const res  = await fetch(`/api/pantheon/score`, { method: "POST" });
      const data = await res.json();
      setResults((prev) => ({ ...prev, ALL: data }));
    } catch (err) {
      setResults((prev) => ({ ...prev, ALL: { error: String(err) } }));
    } finally {
      setAllLoading(false);
    }
  }

  const bySpot = SPORTS_ORDER.map((sport) => ({
    sport,
    players: BENCHMARK_PLAYERS.filter((p) => p.sport === sport),
  })).filter((g) => g.players.length > 0);

  return (
    <div style={{ padding: 40, maxWidth: 960, margin: "0 auto", fontFamily: "monospace" }}>
      <h1 style={{ fontFamily: "serif", fontSize: 28, marginBottom: 4 }}>
        SGC Pantheon — Scoring Admin
      </h1>
      <p style={{ fontSize: 11, color: "#888", marginBottom: 32 }}>
        Temporary calibration tool · Remove after gate is set · 50 benchmark players · 25 sports
      </p>

      {/* Score ALL */}
      <div style={{ marginBottom: 40, padding: 20, background: "#1a1714", borderRadius: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <button
            onClick={scoreAll}
            disabled={allLoading}
            style={{
              padding: "10px 24px", background: "#d97757", color: "white",
              border: "none", borderRadius: 8, fontSize: 14, fontWeight: 700,
              cursor: allLoading ? "not-allowed" : "pointer",
              opacity: allLoading ? 0.6 : 1, fontFamily: "monospace",
            }}
          >
            {allLoading ? "Scoring all players..." : "▶ Score ALL Players"}
          </button>
          <span style={{ fontSize: 11, color: "#666" }}>
            Paginated query — scores every player with achievement data
          </span>
        </div>

        {results.ALL && (
          <div style={{ marginTop: 16 }}>
            {results.ALL.error ? (
              <p style={{ color: "#e87777", fontSize: 12 }}>{results.ALL.error}</p>
            ) : (
              <div style={{ display: "flex", gap: 32, fontSize: 13 }}>
                <span style={{ color: "#e8b44c" }}>
                  <strong>{results.ALL.processed}</strong> scored
                </span>
                <span style={{ color: "#1A7A6D" }}>
                  <strong>{results.ALL.pantheletes}</strong> Pantheletes
                </span>
                <span style={{ color: "#888" }}>
                  <strong>{results.ALL.errors}</strong> errors
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Benchmark players grouped by sport */}
      <h2 style={{ fontSize: 15, marginBottom: 20, fontFamily: "serif", color: "#3d3935" }}>
        Benchmark Players — 50 across 25 sports
      </h2>

      {bySpot.map(({ sport, players }) => (
        <div key={sport} style={{ marginBottom: 28 }}>
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: "0.1em",
            textTransform: "uppercase", color: "#888", marginBottom: 8,
            borderBottom: "1px solid #e0d8d0", paddingBottom: 4,
          }}>
            {sport} · {players.length}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {players.map(({ de_id, name }) => (
              <div key={de_id} style={{
                background: "#faf8f5", border: "1px solid #e0d8d0",
                borderRadius: 8, padding: "12px 16px",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: results[de_id] ? 10 : 0 }}>
                  <span style={{ fontSize: 10, color: "#aaa", width: 90, flexShrink: 0 }}>{de_id}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, fontFamily: "serif", flex: 1 }}>{name}</span>
                  <button
                    onClick={() => scoreOne(de_id)}
                    disabled={loading === de_id}
                    style={{
                      padding: "5px 14px", background: "#3d3935", color: "white",
                      border: "none", borderRadius: 6, fontSize: 11, fontWeight: 700,
                      cursor: loading === de_id ? "not-allowed" : "pointer",
                      opacity: loading === de_id ? 0.6 : 1, fontFamily: "monospace",
                      flexShrink: 0,
                    }}
                  >
                    {loading === de_id ? "..." : "Score →"}
                  </button>
                </div>

                {results[de_id] && (
                  <div>
                    {results[de_id].error ? (
                      <p style={{ color: "red", fontSize: 11, margin: 0 }}>{results[de_id].error}</p>
                    ) : (
                      <div>
                        <div style={{ display: "flex", gap: 20, marginBottom: 8, fontSize: 11, color: "#555" }}>
                          <span><strong style={{ color: "#1a1714" }}>{results[de_id].total_score}</strong> pts</span>
                          <span>Dominant: <strong>{results[de_id].dominant}</strong></span>
                          <span>Panthelete: <strong style={{ color: results[de_id].is_panthelete ? "#1A7A6D" : "#B5333E" }}>
                            {results[de_id].is_panthelete ? "✓ YES" : "✗ NO"}
                          </strong></span>
                          <span>Dims ≥20%: <strong>{results[de_id].dims_above_20pct}</strong></span>
                          {results[de_id].has_zero_dim && (
                            <span style={{ color: "#B5333E" }}>⚠ zero dim</span>
                          )}
                        </div>
                        {results[de_id].dimensions && (
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {results[de_id].dimensions.map((d: any) => (
                              <span key={d.dimension} style={{
                                fontSize: 10, padding: "3px 10px", borderRadius: 20,
                                background: DIM_COLORS[d.dimension] ?? "#888",
                                color: "white", fontWeight: 700,
                              }}>
                                {d.dimension} {d.capped_score}
                                {d.is_a_plus && " A+"}
                                <span style={{ opacity: 0.75 }}> ({d.pct_ceiling}%)</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}