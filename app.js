const STORAGE = { user: "commonplace-user", stories: "commonplace-stories" };

function getUser() {
  try { return JSON.parse(localStorage.getItem(STORAGE.user)); } catch { return null; }
}

function getStories() {
  try { return JSON.parse(localStorage.getItem(STORAGE.stories)) || []; } catch { return []; }
}

function saveStories(stories) {
  localStorage.setItem(STORAGE.stories, JSON.stringify(stories));
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
}

function setFeedback(form, message, kind = "error") {
  const feedback = form.querySelector(".form-feedback");
  if (!feedback) return;
  feedback.textContent = message;
  feedback.className = `form-feedback ${kind}`;
}

function initMenu() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (!toggle || !nav) return;
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("nav-open", open);
  });
}

function initNewsletter() {
  const form = document.querySelector(".newsletter-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.innerHTML = "You're on the list <span>✓</span>";
    button.disabled = true;
    form.querySelector(".form-note").textContent = "Thanks for joining us. Look out for a note soon.";
  });
}

function initAuth() {
  const registerForm = document.querySelector("#register-form");
  if (registerForm) {
    registerForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(registerForm);
      const name = formData.get("name").trim();
      const email = formData.get("email").trim().toLowerCase();
      const password = formData.get("password");
      if (password.length < 6) return setFeedback(registerForm, "Please use at least 6 characters for your password.");
      localStorage.setItem(STORAGE.user, JSON.stringify({ name, email, password }));
      window.location.href = "dashboard.html";
    });
  }

  const loginForm = document.querySelector("#login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(loginForm);
      const user = getUser();
      const email = formData.get("email").trim().toLowerCase();
      const password = formData.get("password");
      if (!user || user.email !== email || user.password !== password) {
        return setFeedback(loginForm, "Those details don't match a saved account. Create an account first or try again.");
      }
      window.location.href = "dashboard.html";
    });
  }
}

function renderDashboard(filter = "all") {
  const list = document.querySelector("#dashboard-stories");
  if (!list) return;
  const user = getUser();
  const stories = getStories().filter((story) => !user || story.authorEmail === user.email);
  const published = stories.filter((story) => story.status === "published").length;
  const drafts = stories.length - published;
  document.querySelector("#all-count").textContent = stories.length;
  document.querySelector("#published-count").textContent = published;
  document.querySelector("#draft-count").textContent = drafts;
  const visible = stories.filter((story) => filter === "all" || story.status === filter).sort((a, b) => b.updatedAt - a.updatedAt);
  if (!visible.length) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">✳</span><p class="eyebrow">${filter === "all" ? "A BLANK PAGE" : `NO ${filter.toUpperCase()} STORIES YET`}</p><h2>${filter === "all" ? "Your first story starts here." : "Nothing on this shelf yet."}</h2><p class="muted">${filter === "all" ? "Every good story begins with a first sentence." : "Try another shelf or write something new."}</p><a class="button button-dark" href="create-blog.html">Write a story <span>↗</span></a></div>`;
    return;
  }
  list.innerHTML = visible.map((story) => `<article class="dashboard-story"><div class="story-initial">${escapeHTML(story.title.charAt(0).toUpperCase())}</div><div class="dashboard-story-copy"><p class="category">${escapeHTML(story.category)} <span>·</span> ${story.status === "published" ? "PUBLISHED" : "DRAFT"}</p><h2>${escapeHTML(story.title)}</h2><p class="muted">${escapeHTML(story.excerpt || story.body.slice(0, 115) + (story.body.length > 115 ? "…" : ""))}</p></div><div class="dashboard-story-meta"><span class="status-pill ${story.status}">${story.status === "published" ? "Published" : "Draft"}</span><time>${new Date(story.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time><button class="delete-story" data-story-id="${story.id}" aria-label="Delete ${escapeHTML(story.title)}">×</button></div></article>`).join("");
  list.querySelectorAll(".delete-story").forEach((button) => button.addEventListener("click", () => {
    saveStories(getStories().filter((story) => story.id !== button.dataset.storyId));
    renderDashboard(filter);
  }));
}

function initDashboard() {
  if (!document.querySelector("#dashboard-stories")) return;
  const user = getUser();
  const greeting = document.querySelector("#user-greeting");
  if (user && greeting) greeting.textContent = `Hello, ${user.name.split(" ")[0]}`;
  document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => {
    document.querySelector(".tab-button.active")?.classList.remove("active");
    button.classList.add("active");
    renderDashboard(button.dataset.filter);
  }));
  document.querySelectorAll(".signout-button").forEach((button) => button.addEventListener("click", () => {
    localStorage.removeItem(STORAGE.user);
    window.location.href = "index.html";
  }));
  renderDashboard();
}

function initEditor() {
  const form = document.querySelector("#story-form");
  if (!form) return;
  const bodyField = form.querySelector("#story-body");
  const wordCount = form.querySelector("#word-count");
  bodyField.addEventListener("input", () => {
    const words = bodyField.value.trim().split(/\s+/).filter(Boolean).length;
    wordCount.textContent = `${words} ${words === 1 ? "word" : "words"}`;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const submitter = event.submitter;
    const user = getUser();
    const formData = new FormData(form);
    const story = {
      id: crypto.randomUUID(), title: formData.get("title").trim(), category: formData.get("category"),
      excerpt: formData.get("excerpt").trim(), body: formData.get("body").trim(),
      status: submitter?.value === "draft" ? "draft" : "published", authorEmail: user?.email || "guest", updatedAt: Date.now()
    };
    if (!story.title || !story.body) return setFeedback(form, "Add a title and a few words to your story before saving.");
    saveStories([...getStories(), story]);
    window.location.href = "dashboard.html";
  });
  const user = getUser();
  const greeting = document.querySelector("#user-greeting");
  if (user && greeting) greeting.textContent = `Hello, ${user.name.split(" ")[0]}`;
  document.querySelectorAll(".signout-button").forEach((button) => button.addEventListener("click", () => {
    localStorage.removeItem(STORAGE.user);
    window.location.href = "index.html";
  }));
}

function renderHomeStories() {
  const grid = document.querySelector("#story-grid");
  if (!grid) return;
  const stories = getStories().filter((story) => story.status === "published").slice(-3).reverse();
  stories.forEach((story, index) => {
    const card = document.createElement("article");
    card.className = "story-card user-story-card";
    card.innerHTML = `<div class="user-story-art art-tone-${index + 1}"><span>c.</span></div><div class="story-body"><p class="category">${escapeHTML(story.category)} <span>·</span> ${Math.max(1, Math.ceil(story.body.split(/\s+/).length / 200))} MIN</p><h3>${escapeHTML(story.title)}</h3><p class="muted">${escapeHTML(story.excerpt || story.body.slice(0, 90) + "…")}</p><div class="story-meta"><span>By ${escapeHTML(getUser()?.name || "A Commonplace writer")}</span><span>Just now</span></div></div>`;
    grid.prepend(card);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initMenu();
  initNewsletter();
  initAuth();
  initDashboard();
  initEditor();
  renderHomeStories();
});
