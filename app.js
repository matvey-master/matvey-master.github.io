"use strict";

const CONFIG = {
  phone: "8 (981) 300-08-95",
  // Адрес, который принимает заявки: POST с JSON {name, contact, message}, ответ 2xx = принято.
  // Пока пусто, форма готовит текст заявки, а клиент сам отправляет его в чат ВКонтакте.
  endpoint: "",
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Общее ---------- */
let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-on"), 4500);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/* ---------- Меню на телефоне ---------- */
const nav = $("#nav");
const burger = $(".burger");
function setMenu(open) {
  nav.classList.toggle("is-open", open);
  burger.setAttribute("aria-expanded", String(open));
}
burger.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
nav.addEventListener("click", (e) => e.target.closest("a") && setMenu(false));
document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

/* ---------- Вкладки услуг ---------- */
const tabs = $$('[role="tab"]');
const panels = $$(".panel");
function openTab(id) {
  tabs.forEach((t) => {
    const on = t.getAttribute("aria-controls") === id;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  });
  panels.forEach((p) => (p.hidden = p.id !== id));
}
const isPanel = (id) => panels.some((p) => p.id === id);

panels.forEach((p) => p.setAttribute("role", "tabpanel"));
tabs.forEach((tab, i) => {
  tab.addEventListener("click", (e) => {
    e.preventDefault();
    openTab(tab.getAttribute("aria-controls"));
  });
  tab.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== " ") return;
    e.preventDefault();
    const next = step ? tabs[(i + step + tabs.length) % tabs.length] : tab;
    openTab(next.getAttribute("aria-controls"));
    next.focus();
  });
});

// Устройства на коврике открывают свою категорию
$$(".dev").forEach((dev) =>
  dev.addEventListener("click", (e) => {
    e.preventDefault();
    openTab(dev.getAttribute("href").slice(1));
    $("#services").scrollIntoView();
  })
);

const startId = location.hash.slice(1);
openTab(isPanel(startId) ? startId : "pc");
if (isPanel(startId)) $("#services").scrollIntoView();

/* ---------- Нижняя панель не мешает заполнять форму ---------- */
new IntersectionObserver(
  ([entry]) => $("#dock").classList.toggle("is-off", entry.isIntersecting),
  { rootMargin: "0px 0px -25% 0px" }
).observe($("#contacts"));

/* ---------- MAX: контакт ищут по номеру ---------- */
$("#max").addEventListener("click", async () => {
  const ok = await copy("+79813000895");
  toast(ok ? "Номер скопирован. Найдите меня по нему в MAX" : `Найдите меня в MAX по номеру ${CONFIG.phone}`);
});

/* ---------- Форма ---------- */
const form = $("#form");
const done = $("#done");

const rules = {
  name: (v) => (v.length >= 2 ? "" : "Напишите, как к вам обращаться"),
  contact: (v) => {
    const digits = v.replace(/\D/g, "").length;
    const isPhone = /^[\d\s()+-]+$/.test(v) && digits >= 10 && digits <= 15;
    const isNick = /^(@|https?:\/\/|t\.me\/)?[a-z][\w./-]{3,}$/i.test(v);
    return isPhone || isNick ? "" : "Укажите номер телефона полностью или ник, например @ivan";
  },
  message: (v) => (v.length >= 5 ? "" : "Опишите проблему хотя бы парой слов"),
};

function check(name) {
  const field = form.elements[name];
  const error = rules[name](field.value.trim());
  field.setAttribute("aria-invalid", String(Boolean(error)));
  $(`#e-${name}`).textContent = error;
  return !error;
}

Object.keys(rules).forEach((name) => {
  const field = form.elements[name];
  field.addEventListener("input", () => field.getAttribute("aria-invalid") === "true" && check(name));
});

function showDone({ title, text, message }) {
  $("#done-title").textContent = title;
  $("#done-text").textContent = text;
  $("#done-msg").textContent = message || "";
  $("#done-msg").hidden = !message;
  $("#done-vk").hidden = !message;
  form.hidden = true;
  done.hidden = false;
  done.focus({ preventScroll: true });
  done.scrollIntoView({ block: "center" });
}

const submit = $('button[type="submit"]', form);
if (!CONFIG.endpoint) submit.textContent = "Подготовить сообщение";

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#e-form").textContent = "";
  const bad = Object.keys(rules).filter((name) => !check(name));
  if (bad.length) return form.elements[bad[0]].focus();

  const data = Object.fromEntries(Object.keys(rules).map((n) => [n, form.elements[n].value.trim()]));

  if (!CONFIG.endpoint) {
    const message = `Здравствуйте! Меня зовут ${data.name}.\n${data.message}\nСвязь: ${data.contact}`;
    const copied = await copy(message);
    showDone({
      title: "Осталось отправить",
      text: copied
        ? "Текст скопирован. Откройте чат, вставьте его и отправьте."
        : "Скопируйте текст ниже и отправьте его мне в чат.",
      message,
    });
    return;
  }

  submit.disabled = true;
  try {
    const res = await fetch(CONFIG.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(String(res.status));
    form.reset();
    showDone({ title: "Заявка отправлена", text: "Спасибо! Посмотрю и свяжусь с вами." });
  } catch {
    $("#e-form").textContent = `Не получилось отправить. Попробуйте ещё раз или позвоните: ${CONFIG.phone}`;
  } finally {
    submit.disabled = false;
  }
});

$("#again").addEventListener("click", () => {
  done.hidden = true;
  form.hidden = false;
  form.elements.message.focus();
});
