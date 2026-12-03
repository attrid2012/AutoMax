flet currentUser = null;
let currentProfile = null;
let selectedIndustry = "";
let currentPage = "overview";

const $ = id => document.getElementById(id);

function showScreen(id) {
  ["splash", "auth", "industry", "dashboard"].forEach(screen => {
    $(screen).classList.toggle("hidden", screen !== id);
  });
}

function message(id, text) {
  $(id).textContent = text;
}

function notify(text) {
  $("toast").textContent = text;
  setTimeout(() => $("toast").textContent = "", 3000);
}

// SPLASH
setTimeout(async () => {
  showScreen("auth");

  const { data: { session } } =
    await supabaseClient.auth.getSession();

  if (session) {
    currentUser = session.user;
    await openWorkspace();
  }
}, 1400);

// LOGIN / SIGNUP
let mode = "login";

$("loginTab").onclick = () => setMode("login");
$("signupTab").onclick = () => setMode("signup");

function setMode(value) {
  mode = value;

  $("loginTab").classList.toggle("active", value === "login");
  $("signupTab").classList.toggle("active", value === "signup");

  $("nameField").classList.toggle("hidden", value !== "signup");

  $("authButton").textContent =
    value === "login" ? "Login" : "Create Account";

  message("authMessage", "");
}

$("authForm").onsubmit = async e => {
  e.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  try {
   if (mode === "signup") {
    const name = $("name").value.trim();

    if (!name) {
        throw new Error("Please enter your full name.");
    }

    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
            data: { full_name: name }
        }
    });

    if (error) throw error;

    if (!data.session) {
        message(
            "authMessage",
            "Registration successful! Confirm your email, then return and log in."
        );
        return;
    }

    currentUser = data.user;

    await openWorkspace();
}
      const name = $("name").value.trim();

      if (!name) throw new Error("Enter your name.");

      const { data, error } =
        await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name }
          }
        });

      if (error) throw error;

      if (!data.session) {
        message(
          "authMessage",
          "Check your email to confirm your account, then log in."
        );
        return;
      }

      currentUser = data.user;

      await supabaseClient.from("profiles").upsert({
        id: currentUser.id,
        full_name: name
      });

    } else {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      currentUser = data.user;
    }

    await openWorkspace();

  } catch (error) {
    message("authMessage", error.message);
  }
};

// WORKSPACE
async function openWorkspace() {

  const { data, error } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) {
    notify(error.message);
    return;
  }

  currentProfile = data;

  if (!currentProfile || !currentProfile.industry) {
    showScreen("industry");
    return;
  }

  showScreen("dashboard");

  $("userName").textContent =
    currentProfile.full_name || currentUser.email;

  renderPage("overview");
}

// INDUSTRY SELECTION
document.querySelectorAll(".industry").forEach(button => {

  button.onclick = () => {

    selectedIndustry = button.dataset.industry;

    document.querySelectorAll(".industry").forEach(b =>
      b.classList.remove("selected")
    );

    button.classList.add("selected");
  };

});

$("continueButton").onclick = async () => {

  if (!selectedIndustry) {
    message("industryMessage", "Choose an industry.");
    return;
  }

  const { error } = await supabaseClient
    .from("profiles")
    .upsert({
      id: currentUser.id,
      full_name:
        currentProfile?.full_name ||
        currentUser.user_metadata.full_name ||
        "AutoMax User",
      industry: selectedIndustry,
      role: $("profession").value
    });

  if (error) {
    message("industryMessage", error.message);
    return;
  }

  await openWorkspace();
};

// NAVIGATION
document.querySelectorAll(".sidebar button").forEach(button => {

  button.onclick = () => renderPage(button.dataset.page);

});

async function getTasks() {
  const { data, error } = await supabaseClient
    .from("tasks")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

async function getAutomations() {
  const { data, error } = await supabaseClient
    .from("automations")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

function renderPage(page) {
  currentPage = page;

  if (page === "overview") {
    overview();
  } else if (page === "tasks") {
    taskPage();
  } else if (page === "automations") {
    automationPage();
  } else if (page === "activity") {
    activityPage();
  } else if (page === "settings") {
    settingsPage();
  }
}

// DASHBOARD
async function overview() {
  try {
    const tasks = await getTasks();
    const automations = await getAutomations();

    $("mainContent").innerHTML = `
      <h1>Welcome, ${escapeHTML(currentProfile.full_name)}!</h1>
      <p>Your AutoMax workspace</p>

      <div class="card">
        <h2>${tasks.length}</h2>
        Total Tasks
      </div>

      <div class="card">
        <h2>${tasks.filter(t => t.status !== "Completed").length}</h2>
        Pending Tasks
      </div>

      <div class="card">
        <h2>${automations.length}</h2>
        Automations
      </div>

      <button class="primary" onclick="createTask()">
        + Create Task
      </button>

      <button class="primary" onclick="createAutomation()">
        + Create Automation
      </button>
    `;
  } catch (error) {
    notify(error.message);
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// TASK MANAGEMENT
async function createTask() {

  const title = prompt("Enter task title:");

  if (!title?.trim()) return;

  const { error } = await supabaseClient
    .from("tasks")
    .insert({
      user_id: currentUser.id,
      title: title.trim(),
      priority: "Normal",
      status: "Pending"
    });

  if (error) return notify(error.message);

  await logActivity("Task created", title);
  notify("Task created successfully.");

  renderPage(currentPage);
}

async function taskPage() {
  try {
    const tasks = await getTasks();

    $("mainContent").innerHTML = `
      <h1>Task Management</h1>

      <button class="primary" onclick="createTask()">
        + New Task
      </button>

      ${tasks.map(task => `
        <div class="card">
          <h3>${escapeHTML(task.title)}</h3>
          <p>${escapeHTML(task.status)}</p>

          <select onchange="updateTask('${task.id}',this.value)">
            <option ${task.status === "Pending" ? "selected" : ""}>Pending</option>
            <option ${task.status === "In progress" ? "selected" : ""}>In progress</option>
            <option ${task.status === "Completed" ? "selected" : ""}>Completed</option>
          </select>
        </div>
      `).join("")}
    `;
  } catch (error) {
    notify(error.message);
  }
}

async function updateTask(id, status) {
  const { data: task } = await supabaseClient
    .from("tasks")
    .select("*")
    .eq("id", id)
    .eq("user_id", currentUser.id)
    .single();

  const { error } = await supabaseClient
    .from("tasks")
    .update({ status })
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) return notify(error.message);

  await logActivity("Task updated", `${task.title}: ${status}`);

  if (status === "Completed") {
    await runEventAutomations("task_completed", task);
  }

  renderPage("tasks");
}

// AUTOMATION CREATION
async function createAutomation() {

  const name = prompt("Automation name:");
  if (!name?.trim()) return;

  const trigger = prompt(
    "Choose trigger:\n1. manual\n2. task_completed"
  );

  const action = prompt(
    "Choose action:\n1. create_task\n2. notification"
  );

  const validTriggers = ["manual", "task_completed"];
  const validActions = ["create_task", "notification"];

  const triggerType =
    trigger === "2" ? "task_completed" : trigger;

  const actionType =
    action === "2" ? "notification" :
    action === "1" ? "create_task" : action;

  if (
    !validTriggers.includes(triggerType) ||
    !validActions.includes(actionType)
  ) {
    return notify("Invalid trigger or action.");
  }

  const value = prompt("Enter the action text:");

  const config = actionType === "create_task"
    ? { title: value || "Follow-up task" }
    : { message: value || "Automation executed" };

  const { error } = await supabaseClient
    .from("automations")
    .insert({
      user_id: currentUser.id,
      name: name.trim(),
      trigger_type: triggerType,
      action_type: actionType,
      action_config: config,
      is_active: true
    });

  if (error) return notify(error.message);

  await logActivity("Automation created", name);
  notify("Automation created.");
  renderPage("automations");
}

// AUTOMATION EXECUTION
async function executeAutomation(automation, sourceTask = null) {

  if (automation.action_type === "create_task") {

    const title =
      automation.action_config?.title ||
      `Follow up: ${sourceTask?.title || "Completed task"}`;

    const { error } = await supabaseClient
      .from("tasks")
      .insert({
        user_id: currentUser.id,
        title,
        description: `Created by ${automation.name}`,
        priority: "Normal",
        status: "Pending"
      });

    if (error) throw error;

    await logActivity("Automation executed", title);

  } else {

    const msg =
      automation.action_config?.message ||
      "Automation executed";

    await logActivity("Automation executed", msg);
    notify(msg);

  }
}

async function runEventAutomations(trigger, task) {

  const { data, error } = await supabaseClient
    .from("automations")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("trigger_type", trigger)
    .eq("is_active", true);

  if (error) return notify(error.message);

  for (const automation of data || []) {
    try {
      await executeAutomation(automation, task);
    } catch (e) {
      notify(e.message);
    }
  }
}

async function automationPage() {

  try {
    const automations = await getAutomations();

    $("mainContent").innerHTML = `
      <h1>Automation Centre</h1>

      <button class="primary" onclick="createAutomation()">
        + Create Automation
      </button>

      ${automations.map(a => `
        <div class="card">
          <h3>${escapeHTML(a.name)}</h3>
          <p>Trigger: ${escapeHTML(a.trigger_type)}</p>
          <p>Action: ${escapeHTML(a.action_type)}</p>

          <button onclick="runManual('${a.id}')">
            Run Now
          </button>
        </div>
      `).join("")}
    `;
  } catch (error) {
    notify(error.message);
  }
}

async function runManual(id) {

  const { data, error } = await supabaseClient
    .from("automations")
    .select("*")
    .eq("id", id)
    .eq("user_id", currentUser.id)
    .eq("is_active", true)
    .single();

  if (error) return notify(error.message);

  try {
    await executeAutomation(data);
    notify("Automation executed.");
    renderPage("automations");
  } catch (e) {
    notify(e.message);
  }
}

// ACTIVITY LOG
async function logActivity(title, detail) {
  const { error } = await supabaseClient
    .from("activity_logs")
    .insert({
      user_id: currentUser.id,
      title,
      detail
    });

  if (error) console.error(error);
}

async function activityPage() {

  const { data, error } = await supabaseClient
    .from("activity_logs")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return notify(error.message);

  $("mainContent").innerHTML = `
    <h1>Activity History</h1>

    ${(data || []).map(item => `
      <div class="card">
        <b>${escapeHTML(item.title)}</b>
        <p>${escapeHTML(item.detail)}</p>
        <small>${new Date(item.created_at).toLocaleString()}</small>
      </div>
    `).join("")}
  `;
}

// SETTINGS
async function settingsPage() {

  $("mainContent").innerHTML = `
    <h1>Settings</h1>

    <div class="card">
      <label>Name</label>
      <input id="editName" value="${escapeHTML(currentProfile.full_name)}">

      <label>Industry</label>
      <input id="editIndustry" value="${escapeHTML(currentProfile.industry)}">

      <label>Profession</label>
      <input id="editRole" value="${escapeHTML(currentProfile.role)}">

      <button class="primary" onclick="saveSettings()">
        Save Changes
      </button>
    </div>
  `;
}

async function saveSettings() {

  const patch = {
    full_name: $("editName").value.trim(),
    industry: $("editIndustry").value.trim(),
    role: $("editRole").value.trim()
  };

  const { error } = await supabaseClient
    .from("profiles")
    .update(patch)
    .eq("id", currentUser.id);

  if (error) return notify(error.message);

  currentProfile = { ...currentProfile, ...patch };

  $("userName").textContent = patch.full_name;

  await logActivity("Profile updated", "Settings saved");
  notify("Settings saved.");
}

// LOGOUT
$("logoutButton").onclick = async () => {
  await supabaseClient.auth.signOut();
  currentUser = null;
  currentProfile = null;
  showScreen("auth");
};

supabaseClient.auth.onAuthStateChange(async (event, session) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    showScreen("auth");
  }
});
