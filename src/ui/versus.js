// The versus overlay: the room panel (entry, waiting, lobby), the race strip, the opponent's nameplate and the
// result screen's race lines. Korean text lives here; createVersusUi touches the DOM only when called.
import { formatScore, outcome, peerStatus, VERDICT } from "../versus/outcome.js";

const ERROR_TEXT = {
  full: "방이 꽉 찼어요",
  notfound: "방을 찾을 수 없어요",
  unreachable: "연결할 수 없어요",
  nick: "닉네임은 한글·영문·숫자 1–10자",
  lost: "상대와 연결이 끊겼어요",
};

export function versusErrorText(error) {
  return ERROR_TEXT[error] ?? "";
}

export function roomLink(gameUrl, code) {
  return `${gameUrl}?room=${code}`;
}

/** The result screen's two score lines and the verdict (null while the peer still plays). */
export function resultLines(myScore, peerRun, lost, peerName) {
  const verdict = outcome(myScore, peerRun, lost);
  const status = peerStatus(peerRun, lost);
  const note = lost ? "(연결 끊김)" : verdict === null ? "상대 진행 중..." : status;
  return {
    me: { label: "나", score: formatScore(myScore) },
    peer: { label: peerName, score: formatScore(peerRun?.score ?? 0), note },
    verdict,
  };
}

/** 다시 대결: off once I asked (waiting) or the friend is gone; a note when the friend already asked. */
export function rematchView(rematch, gone) {
  if (gone) return { label: "상대가 나갔어요", disabled: true, note: "" };
  if (rematch.me) return { label: "상대 기다리는 중...", disabled: true, note: "" };
  return { label: "다시 대결", disabled: false, note: rematch.peer ? "친구가 다시 대결을 원해요" : "" };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick, className = "") {
  const b = el("button", `btn ${className}`.trim(), label);
  b.type = "button";
  b.addEventListener("click", () => {
    b.blur();
    onClick(b);
  });
  return b;
}

function textInput(className, maxLength, placeholder) {
  const i = el("input", className);
  Object.assign(i, { type: "text", maxLength, placeholder, autocomplete: "off", spellcheck: false });
  i.setAttribute("aria-label", placeholder);
  return i;
}

// a colored dot and a name (player text: textContent only)
function who(color, name, extra = "") {
  const row = el("span", `vs-who ${extra}`.trim());
  const dot = el("span", "vs-dot", "●");
  dot.style.color = color;
  row.append(dot, el("span", "vs-name", name));
  return row;
}

/**
 * `ui` is the overlay (createOverlay): the panel is adopted as one of its screens, and the result lines go in its
 * result slot. Handlers: onCreate(nick), onJoin(nick, code), onCopyLink(btn), onStart(), onLeave(), onRematch().
 */
export function createVersusUi(root, ui, handlers) {
  const { onCreate, onJoin, onCopyLink, onStart, onLeave, onRematch } = handlers;

  // ---- the room panel
  const panel = el("section", "screen panel versus");
  const heading = el("h2", "", "친구와 대결");

  const entry = el("div", "vs-entry");
  const nick = textInput("nick-input", 10, "닉네임");
  const createBtn = button("방 만들기", () => onCreate(nick.value), "primary");
  const code = textInput("nick-input code-input", 4, "방 코드");
  const joinBtn = button("참가", () => onJoin(nick.value, code.value));
  code.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || e.repeat) return;
    e.preventDefault();
    if (!joinBtn.disabled) onJoin(nick.value, code.value);
  });
  const nickRow = el("div", "vs-row");
  nickRow.append(el("span", "vs-label", "닉네임"), nick);
  const joinRow = el("div", "vs-row");
  joinRow.append(code, joinBtn);
  entry.append(nickRow, createBtn, el("p", "vs-or", "또는 친구의 방 코드로 참가"), joinRow);

  const waiting = el("div", "vs-waiting");
  const codeBig = el("p", "vs-code");
  const copyBtn = button("링크 복사", (b) => onCopyLink(b));
  waiting.append(el("p", "vs-label", "방 코드"), codeBig, copyBtn);

  const lobby = el("div", "vs-lobby");
  const lobbyList = el("div", "vs-players");
  const startBtn = button("시작", () => onStart(), "primary");
  lobby.append(lobbyList, startBtn);

  const status = el("p", "vs-status");
  const leaveBtn = button("나가기", () => onLeave());
  panel.append(heading, entry, waiting, lobby, status, leaveBtn);
  ui.adopt(panel);

  function show(part) {
    ui.hideAll();
    status.hidden = false;
    for (const p of [entry, waiting, lobby]) p.hidden = p !== part;
    panel.hidden = false;
  }

  // ---- the race strip (over the snow at the bottom left) and the nameplate over the ghost
  const strip = el("div", "vs-strip");
  const tag = el("div", "vs-tag");
  strip.hidden = tag.hidden = true;
  root.append(strip, tag);
  let stripKey = "";
  let tagKey = "";

  // ---- the result screen's race lines and buttons
  const slot = ui.resultSlot;
  const lines = el("div", "vs-result");
  const verdict = el("p", "vs-verdict");
  const rematchBtn = button("다시 대결", () => onRematch(), "primary");
  const exitBtn = button("나가기", () => onLeave());
  const rematchNote = el("p", "vs-note");
  const resultButtons = el("div", "buttons");
  resultButtons.append(rematchBtn, exitBtn);
  slot.append(lines, verdict, rematchNote, resultButtons);

  return {
    /** Nickname, room code and the two ways in. `busy`: connecting, buttons off. */
    showEntry({ nickname = "", roomCode = "", error = null, busy = false }) {
      show(entry);
      nick.value = nickname;
      code.value = roomCode;
      createBtn.disabled = joinBtn.disabled = busy;
      status.textContent = busy ? "연결 중..." : versusErrorText(error);
      status.classList.toggle("error", !busy && Boolean(error));
      (roomCode ? joinBtn : createBtn).focus();
    },
    showWaiting(roomCode) {
      show(waiting);
      codeBig.textContent = roomCode;
      status.textContent = "친구를 기다리는 중...";
      status.classList.remove("error");
      copyBtn.focus();
    },
    /** me/peer: { name, color }; only the host can start. */
    showLobby({ me, peer, host }) {
      show(lobby);
      lobbyList.replaceChildren(who(me.color, `${me.name} (나)`), who(peer.color, peer.name));
      startBtn.hidden = !host;
      status.textContent = host ? "" : "방장이 시작하기를 기다리는 중";
      status.hidden = host;
      status.classList.remove("error");
      if (host) startBtn.focus();
      else leaveBtn.focus();
    },
    get open() {
      return !panel.hidden;
    },

    /** The strip during a race: `board` from scoreboard(), colors for both dots; null hides it. */
    setStrip(board, colors) {
      const key = board ? JSON.stringify(board) : "";
      if (key === stripKey) return;
      stripKey = key;
      strip.hidden = !board;
      if (!board) return;
      const side = (s, color) => {
        const row = who(color, s.label, s.lead ? "lead" : "");
        row.append(el("span", "vs-score", s.score));
        if (s.status) row.append(el("span", "vs-state", s.status));
        return row;
      };
      strip.replaceChildren(side(board.me, colors.me), side(board.peer, colors.peer));
      if (board.hint) strip.append(el("span", "vs-hint", board.hint));
    },
    /** The opponent's name over their ghost, at game pixel (x, y) (its bottom center); null hides it. */
    setTag(at) {
      const key = at ? `${at.text}|${at.color}|${Math.round(at.x)}|${Math.round(at.y)}` : "";
      if (key === tagKey) return;
      tagKey = key;
      tag.hidden = !at;
      if (!at) return;
      tag.textContent = at.text;
      tag.style.borderColor = at.color;
      tag.style.left = `calc(var(--s) * ${Math.round(at.x)}px)`;
      tag.style.top = `calc(var(--s) * ${Math.round(at.y)}px)`;
    },

    /** The result screen's race part. `rematch`: { me, peer } asked; `gone`: the peer left (or the result is settled). */
    setResult({ myScore, peerRun, lost, peerName, colors, rematch, gone }) {
      const r = resultLines(myScore, peerRun, lost, peerName);
      const mine = who(colors.me, r.me.label);
      mine.append(el("span", "vs-score", r.me.score));
      const theirs = who(colors.peer, r.peer.label);
      theirs.append(el("span", "vs-score", r.peer.score));
      if (r.peer.note) theirs.append(el("span", "vs-state", r.peer.note));
      lines.replaceChildren(mine, theirs);
      // while they still play, "상대 진행 중..." by their live score says it; the verdict comes once both are final
      verdict.hidden = !r.verdict;
      verdict.textContent = r.verdict ? VERDICT[r.verdict] : "";
      verdict.className = `vs-verdict ${r.verdict ?? ""}`.trim();
      const rv = rematchView(rematch, gone);
      rematchBtn.disabled = rv.disabled;
      rematchBtn.textContent = rv.label;
      rematchNote.textContent = rv.note;
      rematchNote.hidden = !rv.note;
    },
  };
}
