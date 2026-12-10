/* =========================================================
   StudySpace – plain JavaScript, no libraries.
   Idea: one object (state) remembers everything, and small
   functions redraw the screen from it.
   ========================================================= */

// ---------- 1. Data ----------
const SEATS_PER_ZONE = 18;
const takenSeats = new Set(["A1","A3","A4","A8","A11","A15","A18","B1","B5","B8","B12","B16"]);

// Build every seat once. Each seat has features that the filters check.
const seats = [];
["A","B"].forEach(zone => {
  for (let i = 0; i < SEATS_PER_ZONE; i++) {
    seats.push({
      id: zone + (i + 1), zone,
      power:    i % 3 !== 0,
      window:   i % 6 < 2,
      desk:     i % 2 === 0,
      computer: i % 4 === 1,
      study:    i % 9 === 8,
      noise:    ["whisper", "low", "any"][i % 3]
    });
  }
});

// ---------- 2. State ----------
const state = {
  mode: "single", groupSize: 4,
  filters: {power:false, window:false, desk:false, computer:false, study:false},
  noise: "any", zone: "A",
  seat: null, pick: null, holds: 0, remaining: 0, minutesHeld: 20, startTime: "14:00",   // pick = seat tapped on the map
  timerId: null, reminded: false, active: false      // active = I am currently holding a seat
};

const $ = id => document.getElementById(id);
const holdSeconds = () => $("demoMode").checked ? 60 : 20 * 60;   // length of one hold
const reminderAt  = () => holdSeconds() / 4;                      // 5 min of 20 (= 15 s in demo)

// ---------- 3. Helpers ----------
function show(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  $(id).classList.add("active");
  window.scrollTo(0, 0);
}
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 3500);
}
// Notification: always shows the in-page toast. If the user allows it, also sends a real browser notification.
// ask = true only when called from a click, because browsers only allow the permission question after a click.
function notify(title, body, ask) {
  toast(title);
  if (!("Notification" in window)) return;
  const send = () => { try { new Notification("StudySpace 📚", { body: title + " " + body }); } catch (e) {} };
  if (Notification.permission === "granted") send();
  else if (ask && Notification.permission === "default") {
    Notification.requestPermission().then(p => { if (p === "granted") send(); });
  }
}
// Popup with an OK button. If cancelText is given, a second button lets the user back out.
function popup(msg, onOk, cancelText, okText) {
  $("modalText").textContent = msg;
  $("modalOk").textContent = okText || "OK";
  $("modalCancel").classList.toggle("hidden", !cancelText);
  $("modalCancel").textContent = cancelText || "";
  $("overlay").classList.add("show");
  $("modalOk").onclick = () => { $("overlay").classList.remove("show"); onOk(); };
  $("modalCancel").onclick = () => $("overlay").classList.remove("show");
}
function mmss(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return m + ":" + s;
}
function addMinutes(time, mins) {            // "14:00" + 20 -> "14:20"
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + mins;
  return String(Math.floor(total / 60) % 24).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function matches(seat) {                      // does this seat pass the filters?
  for (const key in state.filters) if (state.filters[key] && !seat[key]) return false;
  if (state.noise === "whisper") return seat.noise === "whisper";
  if (state.noise === "low")     return seat.noise !== "any";
  return true;
}

// ---------- 4. Welcome screen ----------
document.querySelectorAll("[name=mode]").forEach(r => r.addEventListener("change", () => {
  state.mode = r.value;
  $("groupBox").classList.toggle("hidden", state.mode !== "group");   // group size only for groups
}));
$("findBtn").onclick = () => {
  if (state.mode === "group") state.groupSize = Math.max(2, Number($("groupSize").value) || 2);
  show("filters");
};

// ---------- 5. Filters screen ----------
document.querySelectorAll("[data-filter]").forEach(box => box.addEventListener("change", () => {
  state.filters[box.dataset.filter] = box.checked;
}));
document.querySelectorAll("[name=noise]").forEach(r => r.addEventListener("change", () => state.noise = r.value));
function clearFilters() {
  document.querySelectorAll("[data-filter]").forEach(b => { b.checked = false; state.filters[b.dataset.filter] = false; });
  document.querySelector("[name=noise][value=any]").checked = true;
  state.noise = "any";
}
$("clearBtn").onclick = clearFilters;
$("emptyBtn").onclick = () => { clearFilters(); state.pick = null; drawMap(); };   // button in the "no seats" message
$("applyBtn").onclick = () => { state.pick = null; drawMap(); show("map"); };

// ---------- 6. Seat map ----------
const FILTER_NAMES = {power:"Power plugs", window:"Near a window", desk:"Single desk", computer:"Computer", study:"Single study"};
const NOISE_NAMES  = {whisper:"🤫 Whisper quiet", low:"🔉 Low background", any:"🔊 Any noise"};

function features(seat) {                       // text list of what a seat offers
  const list = [];
  if (seat.power)    list.push("⚡ Power plug");
  if (seat.window)   list.push("🪟 Near a window");
  if (seat.desk)     list.push("Single desk");
  if (seat.computer) list.push("💻 Computer");
  if (seat.study)    list.push("📚 Single study");
  list.push(NOISE_NAMES[seat.noise]);
  return list;
}
function drawChips() {                          // the active filters, shown as chips above the map
  $("chips").innerHTML = "";
  const add = (text, remove) => {
    const c = document.createElement("button");
    c.className = "chip";
    c.textContent = text + " ✕";
    c.setAttribute("aria-label", "Remove filter " + text);
    c.onclick = () => { remove(); state.pick = null; drawMap(); };
    $("chips").appendChild(c);
  };
  for (const key in state.filters) if (state.filters[key]) add(FILTER_NAMES[key], () => {
    state.filters[key] = false;
    document.querySelector('[data-filter="' + key + '"]').checked = false;
  });
  if (state.noise !== "any") add(NOISE_NAMES[state.noise], () => {
    state.noise = "any";
    document.querySelector("[name=noise][value=any]").checked = true;
  });
  const edit = document.createElement("button");
  edit.className = "link";
  edit.style.color = "var(--brand)";
  edit.textContent = "Edit filters";
  edit.onclick = () => show("filters");
  $("chips").appendChild(edit);
}

function drawMap() {
  // Single -> Zone A only, Group -> Zone B only. The other zone is never shown.
  state.zone = state.mode === "group" ? "B" : "A";
  const label = state.mode === "group" ? "Group spots" : "Single spots";
  $("tabs").innerHTML = '<span class="tab active" style="cursor:default">Zone ' + state.zone + ' · ' + label + '</span>';
  drawChips();
  if (state.pick && (state.active || takenSeats.has(state.pick))) state.pick = null;
  // seats
  $("grid").innerHTML = "";
  let available = 0;
  seats.filter(s => s.zone === state.zone).forEach(seat => {
    const b = document.createElement("button");
    const isTaken = takenSeats.has(seat.id);
    const isMine = state.active && seat.id === state.seat;     // the seat I am holding
    const ok = matches(seat) && !state.active;                  // while holding, no new seat can be picked
    // The mark (✓ ✕ ★) and the icons show the status too, not only the color (helps color-blind users)
    const mark = isMine ? "★" : isTaken ? "✕" : "✓";
    const icons = (seat.power ? "⚡" : "") + (seat.window ? "🪟" : "");
    b.innerHTML = '<i class="mark">' + mark + '</i><b>' + seat.id + '</b><small>' + icons + '</small>';
    b.className = "seat " + (isTaken ? "taken" : ok ? "free" : "free dim") + (isMine ? " mine" : "") + (seat.id === state.pick ? " picked" : "");
    const status = isMine ? "your held seat" : isTaken ? "taken" : ok ? "available" : "not selectable";
    b.setAttribute("aria-label", "Seat " + seat.id + ", " + status + ", " + features(seat).join(", "));   // for screen readers
    if (isMine) { b.title = "Your held seat"; b.onclick = () => show("confirm"); }
    else if (isTaken) { b.title = "Already taken"; }
    else if (state.active) { b.title = "You already hold a seat"; }
    else if (!ok) { b.title = "Does not match your filters"; }
    else { available++; b.onclick = () => { state.pick = seat.id; drawMap(); }; }   // tap = show the seat details first
    b.disabled = !isMine && (isTaken || !ok);
    $("grid").appendChild(b);
  });
  $("count").textContent = available + " seat" + (available === 1 ? "" : "s") + " in Zone " + state.zone + " match your filters";
  $("empty").classList.toggle("hidden", !(available === 0 && !state.active));   // friendly message when nothing matches
  const picked = seats.find(s => s.id === state.pick);                         // details card for the tapped seat
  $("seatInfo").classList.toggle("hidden", !picked);
  if (picked) {
    $("seatInfoText").innerHTML = "<b>Seat " + picked.id + "</b><br>" + features(picked).join(" · ");
    $("seatBookBtn").textContent = "Book seat " + picked.id;
  }
  // banner shown while I hold a seat
  $("holdBanner").classList.toggle("hidden", !state.active);
  if (state.active) {
    $("bannerText").textContent = "You are holding seat " + state.seat + " · " + mmss(state.remaining) + " left";
    $("count").textContent = "Cancel your hold if you want to pick a different seat.";
  }
}
$("seatBookBtn").onclick = () => chooseSeat(state.pick);
function chooseSeat(id) {
  state.seat = id;
  const extra = state.mode === "group" ? " (group of " + state.groupSize + ")" : "";
  $("bookSeat").textContent = "Seat " + id + " Available" + extra;
  show("booking");
}

// ---------- 7. Booking form ----------
// Time picker: the up/down buttons change the hour or the minutes.
const time = {h: 14, m: 0};
const pad = n => String(n).padStart(2, "0");
function showTime() {
  $("hourOut").textContent = pad(time.h);
  $("minOut").textContent = pad(time.m);
}
document.querySelectorAll(".step").forEach(btn => btn.onclick = () => {
  const d = Number(btn.dataset.d);                                         // +1 = up, -1 = down
  if (btn.dataset.t === "h") time.h = (time.h - 8 + d + 13) % 13 + 8;       // hours loop between 08 and 20
  else time.m = (time.m + d * 5 + 60) % 60;                                // minutes move in steps of 5
  showTime();
});
showTime();
// Validation: name = letters only, student ID = exactly 10 digits
function showError(inputId, errId, msg) {
  $(errId).textContent = msg;
  $(inputId).classList.toggle("invalid", msg !== "");
  $(inputId).setAttribute("aria-invalid", msg !== "");
}
function validateName() {
  const v = $("name").value.trim();
  let msg = "";
  if (!v) msg = "Please enter your name.";
  else if (!/^\p{L}+(?:[ '’-]\p{L}+)*$/u.test(v)) msg = "Name can only contain letters (spaces between words are fine).";
  showError("name", "nameErr", msg);
  return msg === "";
}
function validateId() {
  const v = $("sid").value.trim();
  let msg = "";
  if (!v) msg = "Please enter your student ID.";
  else if (!/^\d+$/.test(v)) msg = "Student ID must contain numbers only.";
  else if (v.length !== 10) msg = "Student ID must be exactly 10 digits (you typed " + v.length + ").";
  showError("sid", "sidErr", msg);
  return msg === "";
}
// check a field when the user leaves it, then keep re-checking while they fix it
[["name", validateName, "nameErr"], ["sid", validateId, "sidErr"]].forEach(([id, check, errId]) => {
  $(id).addEventListener("blur", check);
  $(id).addEventListener("input", () => { if ($(errId).textContent) check(); });
});

$("confirmBtn").onclick = () => {
  const nameOk = validateName(), idOk = validateId();     // run both, so both errors show at once
  if (!nameOk || !idOk) return;

  takenSeats.add(state.seat);            // the seat is now held, nobody else can pick it
  state.active = true;                   // so the map shows it in red
  state.startTime = pad(time.h) + ":" + pad(time.m);
  state.holds = 1; state.minutesHeld = 20; state.reminded = false;
  state.remaining = holdSeconds();
  updateConfirm();
  show("confirm");
  notify("✅ Seat " + state.seat + " booked", "Held until " + addMinutes(state.startTime, state.minutesHeld) + ".", true);
  clearInterval(state.timerId);
  state.timerId = setInterval(tick, 1000);
};

// ---------- 8. Countdown ----------
function updateRing() {                          // draws the ring and picks green / amber / red
  const total = holdSeconds() * state.holds;      // length of everything held so far
  const fraction = Math.min(Math.max(state.remaining / total, 0), 1);
  $("ringFg").style.strokeDashoffset = 339.3 * (1 - fraction);   // 339.3 = length of the circle (2 x pi x 54)
  const ring = $("timer").parentElement;
  ring.classList.toggle("danger", state.remaining <= reminderAt());
  ring.classList.toggle("warn", state.remaining > reminderAt() && state.remaining <= holdSeconds() / 2);
}
function updateConfirm() {
  $("heldText").textContent = "Seat " + state.seat + " is held until " + addMinutes(state.startTime, state.minutesHeld);
  $("timer").textContent = mmss(state.remaining);
  updateRing();
  const used = state.holds >= 2;
  $("extendBtn").disabled = used;
  $("extendBtn").textContent = used ? "No more extensions" : "Hold for 20 minutes more";
}
function tick() {                         // runs every second
  state.remaining--;
  $("timer").textContent = mmss(Math.max(state.remaining, 0));
  updateRing();
  if (state.active) $("bannerText").textContent = "You are holding seat " + state.seat + " · " + mmss(Math.max(state.remaining, 0)) + " left";
  if (state.remaining === reminderAt() && !state.reminded) {
    state.reminded = true;
    notify("⏰ 5 minutes left on seat " + state.seat, "Extend your hold or it will be released.");
  }
  if (state.remaining <= 0) expireHold();
}
function releaseSeat() {
  clearInterval(state.timerId);
  takenSeats.delete(state.seat);
  state.active = false;
}
function expireHold() {
  releaseSeat();
  notify("⌛ Your hold on seat " + state.seat + " has expired", "The seat is available to other students again.");
  $("expiredText").textContent = "Seat " + state.seat + " is now available for other students.";
  show("expired");
}
$("extendBtn").onclick = () => {
  const extend = () => {
    state.holds++;
    state.remaining += holdSeconds();
    state.minutesHeld += 20;
    state.reminded = false;
    updateConfirm();
  };
  if (state.holds === 1) popup("Last chance to extend the Hold", extend);   // only 2 holds allowed
};
$("cancelHold").onclick = () => popup(                       // ask first, so one tap cannot lose the seat
  "Cancel your hold on seat " + state.seat + "? It will go to other students.",
  () => { releaseSeat(); drawMap(); show("map"); },
  "Keep my seat", "Yes, cancel hold");
$("viewMap").onclick = () => { drawMap(); show("map"); };     // look at the map while the hold runs
$("bannerBtn").onclick = () => show("confirm");
$("expiredOk").onclick = () => { drawMap(); show("map"); };

// ---------- 9. Back buttons ----------
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
  if (b.dataset.go === "map") drawMap();
  show(b.dataset.go);
});

// ---------- 10. Light / dark mode ----------
// The colors live in CSS variables. Setting data-theme on <html> switches which set is used.
function applyTheme(theme) {                       // theme is "light" or "dark"
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;   // makes the dropdown and inputs match
  $("themeBtn").textContent = theme === "dark" ? "☀️" : "🌙";
  $("themeBtn").setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
}
let savedTheme = null;
try { savedTheme = localStorage.getItem("studyspace-theme"); } catch (e) {}   // remembered choice, if any
const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
applyTheme(savedTheme || (systemDark ? "dark" : "light"));   // first visit: follow the device setting

$("themeBtn").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("studyspace-theme", next); } catch (e) {}
};
