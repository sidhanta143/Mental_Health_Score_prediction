// ---------- Settings ----------
// Address of your FastAPI server (run: uvicorn main:app --reload)
const API_BASE = "https://mental-health-score-prediction-rcik.onrender.com";

// Assumed range of the model's score. Change if your data uses a different scale.
const SCORE_MIN = 0;
const SCORE_MAX = 10;

// ---------- Elements ----------
const form = document.getElementById("predict-form");
const submitBtn = document.getElementById("submit-btn");
const btnText = submitBtn.querySelector(".btn-text");
const errorBox = document.getElementById("error");
const statusEl = document.getElementById("status");

const resultEmpty = document.getElementById("result-empty");
const resultFilled = document.getElementById("result-filled");
const scoreValue = document.getElementById("score-value");
const scoreMax = document.getElementById("score-max");
const gaugeMax = document.getElementById("gauge-max");
const marker = document.getElementById("marker");
const bandTitle = document.getElementById("band-title");
const bandText = document.getElementById("band-text");
const resultPanel = document.getElementById("result");

scoreMax.textContent = `/ ${SCORE_MAX}`;
gaugeMax.textContent = SCORE_MAX;

// ---------- Live slider values ----------
document.querySelectorAll('input[type="range"]').forEach((slider) => {
  const out = document.querySelector(`output[for="${slider.id}"]`);
  const update = () => {
    slider.style.setProperty("--pct", ((slider.value - slider.min) / (slider.max - slider.min)) * 100 + "%");
    out.textContent = `${slider.value} ${out.dataset.unit || ""}`.trim();
  };
  slider.addEventListener("input", update);
  update();
});

// ---------- Server status ----------
async function checkServer() {
  try {
    const res = await fetch(`${API_BASE}/`);
    if (!res.ok) throw new Error();
    statusEl.textContent = "Server connected";
    statusEl.className = "status ok";
  } catch {
    statusEl.textContent = "Server not reachable. Start the API and reload this page.";
    statusEl.className = "status down";
  }
}
checkServer();

// ---------- Helpers ----------
function getPayload() {
  const data = new FormData(form);
  return {
    age: parseInt(data.get("age"), 10),
    gender: data.get("gender"),
    country: data.get("country"),
    academic_level: data.get("academic_level"),
    most_used_platform: data.get("most_used_platform"),
    purpose_of_use: data.get("purpose_of_use"),
    avg_daily_usage_hours: parseFloat(data.get("avg_daily_usage_hours")),
    daily_unlocks: parseInt(data.get("daily_unlocks"), 10),
    study_hours: parseFloat(data.get("study_hours")),
    physical_activity_hours: parseFloat(data.get("physical_activity_hours")),
    sleep_hours_per_night: parseFloat(data.get("sleep_hours_per_night")),
    stress_level: data.get("stress_level"),
  };
}

function validate(p) {
  if (!Number.isInteger(p.age) || p.age < 10 || p.age > 100) {
    return "Enter an age between 10 and 100.";
  }
  if (!Number.isInteger(p.daily_unlocks) || p.daily_unlocks < 0) {
    return "Enter the number of phone unlocks as 0 or more.";
  }
  return null;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.classList.toggle("loading", isLoading);
  btnText.textContent = isLoading ? "Calculating…" : "Get my estimate";
}

// Turn FastAPI error bodies into a readable message
function readApiError(body) {
  if (!body || body.detail === undefined) return "The server returned an error.";
  if (typeof body.detail === "string") return body.detail;
  if (Array.isArray(body.detail)) {
    return body.detail
      .map((d) => `${(d.loc || []).slice(1).join(" ")}: ${d.msg}`)
      .join("; ");
  }
  return "The server returned an error.";
}

function describe(score) {
  const share = (score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
  if (share < 0.4) {
    return {
      title: "Lower range",
      text: "Based on your answers, the model places you toward the lower end. Sleep, activity and time away from the screen are usually the habits that shift this the most.",
    };
  }
  if (share < 0.7) {
    return {
      title: "Middle range",
      text: "Your answers sit in the middle of the scale. Small changes to sleep, screen time or stress can move the estimate.",
    };
  }
  return {
    title: "Higher range",
    text: "Your answers point toward the higher end of the scale, which in survey data goes with better reported wellbeing.",
  };
}

function buildTips(p) {
  const t = [];
  if (p.sleep_hours_per_night < 6) t.push("Try for 7 to 9 hours of sleep. It is one of the strongest links to better wellbeing.");
  if (p.avg_daily_usage_hours >= 5) t.push(`You spend ${p.avg_daily_usage_hours} hours a day on social media. A daily limit of 2 to 3 hours could help.`);
  if (p.daily_unlocks > 100) t.push("Over 100 unlocks a day means frequent checking. Try notification-free blocks.");
  if (p.physical_activity_hours < 0.5) t.push("Even a 20 minute walk each day can lift your mood.");
  if (p.stress_level === "High" || p.stress_level === "Very High") t.push("When stress is high, short breaks and talking to someone you trust can help.");
  if (!t.length) t.push("Your routine looks balanced. Keep it up.");
  return t.slice(0, 3);
}

function showResult(score, payload) {
  const clamped = Math.min(Math.max(score, SCORE_MIN), SCORE_MAX);
  const pct = ((clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)) * 100;
  const info = describe(score);

  scoreValue.textContent = score.toFixed(1);
  bandTitle.textContent = info.title;
  bandText.textContent = info.text;

  const share = (score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
  const level = share < 0.4 ? "low" : share < 0.7 ? "mid" : "high";
  resultPanel.className = `result is-${level}`;
  document.getElementById("face").textContent = { low: "😟", mid: "😐", high: "😊" }[level];
  const tips = document.getElementById("tips");
  tips.innerHTML = "";
  buildTips(payload).forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    tips.appendChild(li);
  });

  resultEmpty.hidden = true;
  resultFilled.hidden = false;

  // Start at 0 then animate to position
  marker.style.left = "0%";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    marker.style.left = `${pct}%`;
  }));

  if (window.matchMedia("(max-width: 52rem)").matches) {
    resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ---------- Submit ----------
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError();

  const payload = getPayload();
  const problem = validate(payload);
  if (problem) {
    showError(problem);
    return;
  }

  setLoading(true);
  try {
    const res = await fetch(`${API_BASE}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const body = await res.json().catch(() => null);

    if (!res.ok) {
      showError(readApiError(body));
      return;
    }

    showResult(body.predicted_mental_health_score, payload);
  } catch {
    showError(`Could not reach the server at ${API_BASE}. Check that the API is running, then try again.`);
    statusEl.textContent = "Server not reachable. Start the API and reload this page.";
    statusEl.className = "status down";
  } finally {
    setLoading(false);
  }
});
