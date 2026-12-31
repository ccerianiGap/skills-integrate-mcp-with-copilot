document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const activitySelect = document.getElementById("activity");
  const signupContainer = document.getElementById("signup-container");
  const signupForm = document.getElementById("signup-form");
  const messageDiv = document.getElementById("message");
  const authButton = document.getElementById("auth-button");
  const loginDialog = document.getElementById("login-dialog");
  const loginForm = document.getElementById("login-form");
  const loginMessage = document.getElementById("login-message");
  let isTeacher = false;

  function showMessage(element, message, kind) {
    element.textContent = message;
    element.className = kind;
    element.classList.remove("hidden");
    setTimeout(() => element.classList.add("hidden"), 5000);
  }

  function updateAuthControls() {
    authButton.textContent = isTeacher
      ? "\u{1F464} Log out"
      : "\u{1F464} Teacher login";
    signupContainer.classList.toggle("hidden", !isTeacher);
  }

  async function fetchAuthStatus() {
    const response = await fetch("/auth/status");
    if (!response.ok) {
      throw new Error("Unable to check teacher login status.");
    }
    const status = await response.json();
    isTeacher = status.authenticated;
    updateAuthControls();
  }

  async function fetchActivities() {
    try {
      const response = await fetch("/activities");
      if (!response.ok) {
        throw new Error("Unable to load activities.");
      }
      const activities = await response.json();
      activitiesList.innerHTML = "";
      activitySelect.replaceChildren(activitySelect.options[0]);

      Object.entries(activities).forEach(([name, details]) => {
        const activityCard = document.createElement("div");
        activityCard.className = "activity-card";

        const spotsLeft =
          details.max_participants - details.participants.length;
        const participantsHTML =
          details.participants.length > 0
            ? `<div class="participants-section">
              <h5>Participants:</h5>
              <ul class="participants-list">
                ${details.participants
                  .map(
                    (email) => `<li>
                      <span class="participant-email">${email}</span>
                      ${
                        isTeacher
                          ? `<button class="delete-btn" data-activity="${name}" data-email="${email}" aria-label="Unregister ${email} from ${name}">Remove</button>`
                          : ""
                      }
                    </li>`
                  )
                  .join("")}
              </ul>
            </div>`
            : "<p><em>No participants yet</em></p>";

        activityCard.innerHTML = `
          <h4>${name}</h4>
          <p>${details.description}</p>
          <p><strong>Schedule:</strong> ${details.schedule}</p>
          <p><strong>Availability:</strong> ${spotsLeft} spots left</p>
          <div class="participants-container">${participantsHTML}</div>
        `;
        activitiesList.appendChild(activityCard);

        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        activitySelect.appendChild(option);
      });

      document.querySelectorAll(".delete-btn").forEach((button) => {
        button.addEventListener("click", handleUnregister);
      });
    } catch (error) {
      activitiesList.textContent =
        "Failed to load activities. Please try again later.";
      console.error("Error fetching activities:", error);
    }
  }

  async function handleUnregister(event) {
    const button = event.currentTarget;
    const activity = button.getAttribute("data-activity");
    const email = button.getAttribute("data-email");

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/unregister?email=${encodeURIComponent(email)}`,
        { method: "DELETE" }
      );
      const result = await response.json();

      if (response.status === 401) {
        isTeacher = false;
        updateAuthControls();
        await fetchActivities();
      }
      if (!response.ok) {
        throw new Error(result.detail || "An error occurred");
      }

      await fetchActivities();
      showMessage(messageDiv, result.message, "success");
    } catch (error) {
      showMessage(messageDiv, error.message, "error");
      console.error("Error unregistering:", error);
    }
  }

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("email").value;
    const activity = activitySelect.value;

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/signup?email=${encodeURIComponent(email)}`,
        { method: "POST" }
      );
      const result = await response.json();

      if (response.status === 401) {
        isTeacher = false;
        updateAuthControls();
        await fetchActivities();
      }
      if (!response.ok) {
        throw new Error(result.detail || "An error occurred");
      }

      signupForm.reset();
      await fetchActivities();
      showMessage(messageDiv, result.message, "success");
    } catch (error) {
      showMessage(messageDiv, error.message, "error");
      console.error("Error signing up:", error);
    }
  });

  authButton.addEventListener("click", async () => {
    if (!isTeacher) {
      loginMessage.classList.add("hidden");
      loginDialog.showModal();
      return;
    }

    try {
      const response = await fetch("/auth/logout", { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Unable to log out.");
      }
      isTeacher = false;
      updateAuthControls();
      await fetchActivities();
      showMessage(messageDiv, result.message, "success");
    } catch (error) {
      showMessage(messageDiv, error.message, "error");
      console.error("Error logging out:", error);
    }
  });

  document.getElementById("cancel-login").addEventListener("click", () => {
    loginDialog.close();
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);

    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.get("username"),
          password: formData.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Unable to log in.");
      }

      isTeacher = true;
      updateAuthControls();
      loginForm.reset();
      loginDialog.close();
      await fetchActivities();
      showMessage(messageDiv, result.message, "success");
    } catch (error) {
      showMessage(loginMessage, error.message, "error");
      console.error("Error logging in:", error);
    }
  });

  async function initialize() {
    try {
      await fetchAuthStatus();
    } catch (error) {
      showMessage(messageDiv, error.message, "error");
      console.error("Error checking login status:", error);
    }
    await fetchActivities();
  }

  initialize();
});
