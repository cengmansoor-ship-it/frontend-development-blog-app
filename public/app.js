const SESSION = { token: "commonplace-token", user: "commonplace-user" };

function getToken() { return localStorage.getItem(SESSION.token); }
function getUser() {
  try { return JSON.parse(localStorage.getItem(SESSION.user)); } catch { return null; }
}
function saveSession({ token, user }) {
  localStorage.setItem(SESSION.token, token);
  localStorage.setItem(SESSION.user, JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem(SESSION.token);
  localStorage.removeItem(SESSION.user);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const response = await fetch(`/api${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && getToken()) clearSession();
    throw new Error(payload.error || "The server could not complete that request.");
  }
  return payload;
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

function setLoading(button, loading) {
  if (!button) return;
  if (loading) {
    button.dataset.originalHTML = button.innerHTML;
    button.disabled = true;
    button.textContent = "Please wait…";
  } else {
    button.disabled = false;
    if (button.dataset.originalHTML) button.innerHTML = button.dataset.originalHTML;
  }
}

function setGreeting(user) {
  const greeting = document.querySelector("#user-greeting");
  if (greeting && user?.name) greeting.textContent = `Hello, ${user.name.split(" ")[0]}`;
}

function initAuth() {
  const registerForm = document.querySelector("#register-form");
  if (registerForm) registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = registerForm.querySelector("button[type=submit]");
    setLoading(submit, true);
    try {
      const form = new FormData(registerForm);
      const session = await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password: form.get("password") }),
      });
      saveSession(session);
      window.location.href = "dashboard.html";
    } catch (error) {
      setFeedback(registerForm, error.message);
      setLoading(submit, false);
    }
  });

  const loginForm = document.querySelector("#login-form");
  if (loginForm) loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = loginForm.querySelector("button[type=submit]");
    setLoading(submit, true);
    try {
      const form = new FormData(loginForm);
      const session = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      saveSession(session);
      window.location.href = "dashboard.html";
    } catch (error) {
      setFeedback(loginForm, error.message);
      setLoading(submit, false);
    }
  });
}

function requireSession() {
  if (!getToken()) {
    window.location.href = "login.html";
    return false;
  }
  return true;
}

function signOut() {
  document.querySelectorAll(".signout-button").forEach((button) => button.addEventListener("click", () => {
    clearSession();
    window.location.href = "index.html";
  }));
}

function storyExcerpt(story) {
  return story.excerpt || story.body.slice(0, 115) + (story.body.length > 115 ? "…" : "");
}

function renderDashboard(stories, filter = "all") {
  const list = document.querySelector("#dashboard-stories");
  const published = stories.filter((story) => story.status === "published").length;
  const drafts = stories.length - published;
  document.querySelector("#all-count").textContent = stories.length;
  document.querySelector("#published-count").textContent = published;
  document.querySelector("#draft-count").textContent = drafts;
  const visible = stories.filter((story) => filter === "all" || story.status === filter);
  if (!visible.length) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">✳</span><p class="eyebrow">${filter === "all" ? "A BLANK PAGE" : `NO ${filter.toUpperCase()} STORIES YET`}</p><h2>${filter === "all" ? "Your first story starts here." : "Nothing on this shelf yet."}</h2><p class="muted">${filter === "all" ? "Every good story begins with a first sentence." : "Try another shelf or write something new."}</p><a class="button button-dark" href="create-blog.html">Write a story <span>↗</span></a></div>`;
    return;
  }
  list.innerHTML = visible.map((story) => `<article class="dashboard-story"><div class="story-initial">${escapeHTML(story.title.charAt(0).toUpperCase())}</div><div class="dashboard-story-copy"><p class="category">${escapeHTML(story.category)} <span>·</span> ${story.status === "published" ? "PUBLISHED" : "DRAFT"}</p><h2><a href="blog.html?id=${encodeURIComponent(story.id)}">${escapeHTML(story.title)}</a></h2><p class="muted">${escapeHTML(storyExcerpt(story))}</p></div><div class="dashboard-story-meta"><span class="status-pill ${story.status}">${story.status === "published" ? "Published" : "Draft"}</span><time>${new Date(story.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time><a class="edit-story" href="create-blog.html?id=${encodeURIComponent(story.id)}" aria-label="Edit ${escapeHTML(story.title)}">Edit</a><button class="delete-story" data-story-id="${escapeHTML(story.id)}" aria-label="Delete ${escapeHTML(story.title)}">×</button></div></article>`).join("");
  list.querySelectorAll(".delete-story").forEach((button) => button.addEventListener("click", async () => {
    if (!window.confirm("Delete this story? This cannot be undone.")) return;
    button.disabled = true;
    try {
      await api(`/blogs/${encodeURIComponent(button.dataset.storyId)}`, { method: "DELETE" });
      stories = stories.filter((story) => story.id !== button.dataset.storyId);
      renderDashboard(stories, filter);
    } catch (error) {
      window.alert(error.message);
      button.disabled = false;
    }
  }));
}

async function initDashboard() {
  if (!document.querySelector("#dashboard-stories")) return;
  if (!requireSession()) return;
  signOut();
  let stories = [];
  let filter = "all";
  try {
    const [{ user }, result] = await Promise.all([api("/auth/me"), api("/blogs/mine")]);
    setGreeting(user);
    const profileName = document.querySelector("#profile-name");
    const profileEmail = document.querySelector("#profile-email");
    const profileAvatar = document.querySelector("#profile-avatar");
    if (profileName) profileName.textContent = user.name;
    if (profileEmail) profileEmail.textContent = user.email;
    if (profileAvatar) profileAvatar.textContent = user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    stories = result.blogs;
    renderDashboard(stories);
  } catch (error) {
    if (!getToken()) window.location.href = "login.html";
    else document.querySelector("#dashboard-stories").innerHTML = `<p class="muted">${escapeHTML(error.message)}</p>`;
  }
  document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => {
    document.querySelector(".tab-button.active")?.classList.remove("active");
    button.classList.add("active");
    filter = button.dataset.filter;
    renderDashboard(stories, filter);
  }));
}

async function initEditor() {
  const form = document.querySelector("#story-form");
  if (!form) return;
  if (!requireSession()) return;
  signOut();
  const storyId = new URLSearchParams(window.location.search).get("id");
  const isEditing = Boolean(storyId);
  const titleField = form.querySelector("#story-title");
  const categoryField = form.querySelector("#story-category");
  const excerptField = form.querySelector("#story-excerpt");
  try {
    const { user } = await api("/auth/me");
    setGreeting(user);
    if (isEditing) {
      const { blog } = await api(`/blogs/${encodeURIComponent(storyId)}`);
      const heading = document.querySelector(".editor-heading");
      document.title = "Edit your story — Commonplace";
      heading.querySelector(".eyebrow").textContent = "EDIT YOUR STORY";
      heading.querySelector("h1").innerHTML = "Make it <em>better.</em>";
      heading.querySelector("p:last-child").textContent = "Update your story, then save it as a draft or publish it.";
      titleField.value = blog.title;
      if (![...categoryField.options].some((option) => option.value === blog.category)) {
        categoryField.add(new Option(blog.category, blog.category));
      }
      categoryField.value = blog.category;
      excerptField.value = blog.excerpt || "";
      form.querySelector("#story-body").value = blog.body;
      form.querySelector('button[value="draft"]').textContent = "Save draft changes";
      form.querySelector('button[value="published"]').innerHTML = "Save and publish <span>↗</span>";
      document.querySelector(".editor-heading .eyebrow").textContent = `EDITING ${blog.status.toUpperCase()}`;
    }
  } catch (error) {
    if (!getToken()) window.location.href = "login.html";
    else setFeedback(form, error.message);
    return;
  }
  const bodyField = form.querySelector("#story-body");
  const wordCount = form.querySelector("#word-count");
  bodyField.addEventListener("input", () => {
    const words = bodyField.value.trim().split(/\s+/).filter(Boolean).length;
    wordCount.textContent = `${words} ${words === 1 ? "word" : "words"}`;
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const submitter = event.submitter;
    const submitButtons = [...form.querySelectorAll("button[type=submit]")];
    submitButtons.forEach((button) => setLoading(button, true));
    try {
      await api(isEditing ? `/blogs/${encodeURIComponent(storyId)}` : "/blogs", {
        method: isEditing ? "PATCH" : "POST",
        body: JSON.stringify({
          title: formData.get("title"), category: formData.get("category"),
          excerpt: formData.get("excerpt"), body: formData.get("body"), status: submitter?.value || "published",
        }),
      });
      window.location.href = "dashboard.html";
    } catch (error) {
      setFeedback(form, error.message);
      submitButtons.forEach((button) => setLoading(button, false));
    }
  });
}

function renderHomeStory(story, index = 0) {
  const card = document.createElement("article");
  card.className = "story-card user-story-card";
  const readTime = Math.max(1, Math.ceil(story.body.split(/\s+/).length / 200));
  card.innerHTML = `<div class="user-story-art art-tone-${(index % 3) + 1}"><span>c.</span></div><div class="story-body"><p class="category">${escapeHTML(story.category)} <span>·</span> ${readTime} MIN</p><h3><a href="blog.html?id=${encodeURIComponent(story.id)}">${escapeHTML(story.title)}</a></h3><p class="muted">${escapeHTML(storyExcerpt(story))}</p><div class="story-meta"><span>By ${escapeHTML(story.author?.name || "Commonplace writer")}</span><span>${new Date(story.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></div><a class="story-read-link" href="blog.html?id=${encodeURIComponent(story.id)}">Read story ↗</a></div>`;
  return card;
}

async function renderHomeStories() {
  const grid = document.querySelector("#story-grid");
  if (!grid) return;
  try {
    const { blogs } = await api("/blogs");
    const search = document.querySelector("#story-search");
    const categoryFilter = document.querySelector("#story-category-filter");
    if (categoryFilter) {
      [...new Set(blogs.map((blog) => blog.category).filter(Boolean))].sort().forEach((category) => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category;
        categoryFilter.append(option);
      });
    }
    const renderFiltered = () => {
      const term = search?.value.trim().toLocaleLowerCase() || "";
      const category = categoryFilter?.value || "all";
      const filtered = blogs.filter((blog) => (category === "all" || blog.category === category)
        && (!term || `${blog.title} ${blog.category} ${blog.excerpt} ${blog.body}`.toLocaleLowerCase().includes(term)));
      grid.replaceChildren();
      if (!filtered.length) {
        grid.innerHTML = blogs.length
          ? `<p class="muted">No stories match those filters. Try another search or category.</p>`
          : `<p class="muted">No published stories yet. Be the first to <a href="register.html">write one</a>.</p>`;
        return;
      }
      filtered.forEach((story, index) => grid.append(renderHomeStory(story, index)));
    };
    search?.addEventListener("input", renderFiltered);
    categoryFilter?.addEventListener("change", renderFiltered);
    renderFiltered();
  } catch (error) {
    console.error("Could not load published stories:", error.message);
    grid.innerHTML = `<p class="muted">Stories are temporarily unavailable. Please refresh in a moment.</p>`;
  }
}

async function initBlogDetail() {
  const page = document.querySelector("#blog-detail");
  if (!page) return;
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    page.innerHTML = `<div class="detail-state"><p class="eyebrow">STORY NOT FOUND</p><h1>This page needs a story link.</h1><a class="button button-dark" href="index.html#latest">Browse stories <span>↗</span></a></div>`;
    return;
  }
  try {
    const { blog } = await api(`/blogs/${encodeURIComponent(id)}`);
    const paragraphs = blog.body.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
      .map((part) => `<p>${escapeHTML(part).replace(/\n/g, "<br>")}</p>`).join("");
    document.title = `${blog.title} — Commonplace`;
    page.innerHTML = `<header class="detail-header"><p class="eyebrow">${escapeHTML(blog.category)} <span>·</span> ${blog.status === "draft" ? "DRAFT" : "A COMMONPLACE STORY"}</p><h1>${escapeHTML(blog.title)}</h1>${blog.excerpt ? `<p class="detail-excerpt">${escapeHTML(blog.excerpt)}</p>` : ""}<div class="detail-byline"><span>By ${escapeHTML(blog.author?.name || "Commonplace writer")}</span><time>${new Date(blog.updatedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}</time></div></header><div class="detail-body">${paragraphs}</div>`;
  } catch (error) {
    page.innerHTML = `<div class="detail-state"><p class="eyebrow">STORY NOT FOUND</p><h1>This story isn't available.</h1><p class="muted">It may have been removed, or it may be a private draft.</p><a class="button button-dark" href="index.html#latest">Browse stories <span>↗</span></a></div>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initMenu();
  initNewsletter();
  initAuth();
  initDashboard();
  initEditor();
  renderHomeStories();
  initBlogDetail();
});
