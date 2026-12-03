const urlInput = document.getElementById("url");
const instructionInput = document.getElementById("instruction");
const loading = document.getElementById("loading");
const planResult = document.getElementById("planResult");
const progressList = document.getElementById("progressList");
const progressBar = document.getElementById("progressBar");
const summary = document.getElementById("summary");
const runsTable = document.getElementById("runsTable");
const consoleErrors = document.getElementById("consoleErrors");
const networkFailures = document.getElementById("networkFailures");
const brokenLinks = document.getElementById("brokenLinks");
const screenshots = document.getElementById("screenshots");

let currentRunId = null;

function credentialsPayload() {
  return {
    email: document.getElementById("email").value,
    username: document.getElementById("username").value,
    password: document.getElementById("password").value,
    otp: document.getElementById("otp").value,
  };
}

function setLoading(state) {
  loading.classList.toggle("hidden", !state);
}

function appendProgress(text) {
  const li = document.createElement("li");
  li.textContent = text;
  progressList.prepend(li);
}

function setProgressPercent(pct) {
  progressBar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

function bindProgress(runId) {
  if (!runId) return;
  const source = new EventSource(`/api/progress/${runId}`);
  let stepsSeen = 0;
  source.onmessage = (event) => {
    const data = JSON.parse(event.data);
    appendProgress(`${data.event}: ${JSON.stringify(data.payload)}`);

    if (["step_started", "step_passed", "step_failed"].includes(data.event)) {
      stepsSeen += 1;
      setProgressPercent(20 + stepsSeen * 6);
    }
    if (data.event === "screenshot_saved" && data.payload?.screenshot) {
      const img = document.createElement("img");
      img.src = `/screenshots/${data.payload.screenshot}`;
      img.alt = `Screenshot ${data.payload.step_number || ""}`;
      screenshots.prepend(img);
    }
    if (data.event === "run_completed") {
      setProgressPercent(100);
      source.close();
      loadRuns();
    }
  };
}

async function postJson(path, payload) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || "Request failed");
  }
  return response.json();
}

document.getElementById("scanBtn")?.addEventListener("click", async () => {
  try {
    setLoading(true);
    setProgressPercent(5);
    progressList.innerHTML = "";
    screenshots.innerHTML = "";
    const result = await postJson("/api/scan", { url: urlInput.value });
    currentRunId = result.run_id;
    bindProgress(currentRunId);
    summary.textContent = `Scan complete. Status ${result.http_status}, links ${result.link_count}.`;

    consoleErrors.innerHTML = "";
    (result.console_errors || []).forEach((e) => {
      const li = document.createElement("li");
      li.textContent = `${e.source}: ${e.message}`;
      consoleErrors.appendChild(li);
    });

    networkFailures.innerHTML = "";
    (result.failed_requests || []).forEach((e) => {
      const li = document.createElement("li");
      li.textContent = `${e.method} ${e.url} - ${e.failure_text}`;
      networkFailures.appendChild(li);
    });

    brokenLinks.innerHTML = "";
    (result.broken_links || []).forEach((e) => {
      const li = document.createElement("li");
      li.textContent = `${e.url} - ${e.status_code || "error"} ${e.error_message || ""}`;
      brokenLinks.appendChild(li);
    });
  } catch (error) {
    summary.textContent = error.message;
  } finally {
    setLoading(false);
    loadRuns();
  }
});

document.getElementById("planBtn")?.addEventListener("click", async () => {
  try {
    setLoading(true);
    const result = await postJson("/api/plan", {
      url: urlInput.value || undefined,
      instruction: instructionInput.value,
    });
    planResult.textContent = JSON.stringify(result, null, 2);
  } catch (error) {
    planResult.textContent = error.message;
  } finally {
    setLoading(false);
  }
});

document.getElementById("runBtn")?.addEventListener("click", async () => {
  try {
    setLoading(true);
    setProgressPercent(8);
    progressList.innerHTML = "";
    screenshots.innerHTML = "";
    const result = await postJson("/api/run", {
      url: urlInput.value,
      instruction: instructionInput.value,
      credentials: credentialsPayload(),
      stop_on_failure: false,
    });
    currentRunId = result.run_id;
    bindProgress(currentRunId);
    summary.textContent = `Run ${result.status}. Passed: ${result.passed_steps}, Failed: ${result.failed_steps}`;
  } catch (error) {
    summary.textContent = error.message;
  } finally {
    setLoading(false);
  }
});

async function loadRuns() {
  try {
    const response = await fetch("/api/runs");
    const runs = await response.json();
    runsTable.innerHTML = "";

    runs.forEach((run) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${run.id}</td>
        <td>${run.url}</td>
        <td><span class="badge">${run.status}</span></td>
        <td>${run.passed_steps}/${run.total_steps}</td>
        <td>${run.duration_seconds || "-"}</td>
        <td>
          <button data-report="${run.id}">Report</button>
          <button data-rerun="${run.id}">Re-run</button>
          <button data-delete="${run.id}">Delete</button>
        </td>
      `;
      runsTable.appendChild(tr);
    });
  } catch {
    runsTable.innerHTML = "<tr><td colspan='6'>Failed to load runs</td></tr>";
  }
}

runsTable?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) return;

  if (target.dataset.report) {
    window.open(`/reports/${target.dataset.report}`, "_blank");
  }

  if (target.dataset.rerun) {
    await postJson(`/api/runs/${target.dataset.rerun}/rerun`, {});
    loadRuns();
  }

  if (target.dataset.delete) {
    await fetch(`/api/runs/${target.dataset.delete}`, { method: "DELETE" });
    loadRuns();
  }
});

loadRuns();
