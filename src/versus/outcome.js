// What the race's scoreboard and result screen say about the two runs. Pure.
export const VERDICT = { win: "승리", lose: "패배", draw: "무승부" };

/** The peer's run is over: out, finished, or the connection is lost (their last score stands). */
export function peerFinished(peerRun, lost) {
  return lost || peerRun?.state === "out" || peerRun?.state === "done";
}

/** "win" / "lose" / "draw" once both runs are final (mine always is, on the result screen), else null. */
export function outcome(myScore, peerRun, lost) {
  if (!peerFinished(peerRun, lost)) return null;
  const theirs = peerRun?.score ?? 0;
  return myScore > theirs ? "win" : myScore < theirs ? "lose" : "draw";
}

/** Shown on the strip while Esc can end my race (the opponent is gone). */
export const EXIT_HINT = "Esc: 결과 보기";

const STATUS = { out: "탈락", done: "완주", away: "자리 비움" };

export function peerStatus(peerRun, lost) {
  if (lost) return "연결 끊김";
  const state = peerRun?.state;
  return typeof state === "string" && Object.hasOwn(STATUS, state) ? STATUS[state] : "";
}

export function formatScore(n) {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Both sides of the race strip: the higher score leads, a tie has no leader. */
export function scoreboard(myScore, peerRun, lost, peerNick, canExit = false) {
  const theirs = peerRun?.score ?? 0;
  return {
    me: { label: "나", score: formatScore(myScore), lead: myScore > theirs },
    peer: { label: peerNick, score: formatScore(theirs), lead: theirs > myScore, status: peerStatus(peerRun, lost) },
    hint: canExit ? EXIT_HINT : "",
  };
}
