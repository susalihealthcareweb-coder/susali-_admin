"use client";
import { useEffect } from "react";

// Turns the browser's one-at-a-time "Please fill in this field" bubble into a message under
// every compulsory field that is empty, on every form. Mounted once in the root layout.
const nameOf = (el) => {
  const label = el.labels?.[0];
  const text = (label?.querySelector(".label") || label)?.textContent || el.getAttribute("aria-label") || "";
  return text.replace(/\(.*?\)/g, "").replace(/[*?:]/g, "").replace(/^your /i, "").trim();
};
const lower = (s) => (/^(PIN|OTP|HR|GST|GPS)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export function hintFor(el) {
  const v = el.validity, name = nameOf(el);
  if (el.type === "checkbox") return el.closest("[role=group]") ? "Tick at least one." : "Tick this box to continue.";
  if (v.valueMissing || v.customError) return name ? `${el.tagName === "SELECT" || /date/.test(el.type) ? "Choose" : "Enter"} ${/^(why|what|give)\b/i.test(name) ? "an answer here" : `the ${lower(name)}`}.` : "This field is compulsory.";
  if (v.typeMismatch) return "Enter a valid email address.";
  if (v.patternMismatch) return el.title || "This is not in the right format.";
  if (v.tooShort) return `Enter at least ${el.minLength} characters.`;
  if (v.rangeUnderflow) return `Enter ${el.min} or more.`;
  if (v.rangeOverflow) return el.type === "date" ? "This date is in the future." : `Enter ${el.max} or less.`;
  return el.validationMessage;
}

const noteAfter = (el) => {
  const p = el.parentElement;
  // Inputs with an icon or prefix sit in a wrapper: the message goes below the wrapper.
  return el.type === "checkbox" ? el.closest("[role=group]") || el.closest("label") || el : p?.matches(".relative, .flex") ? p : el;
};
function clear(el) {
  if (!el.dataset.hint) return;
  document.getElementById(el.dataset.hint)?.remove();
  delete el.dataset.hint;
  el.removeAttribute("aria-invalid");
  el.removeAttribute("aria-describedby");
}

export default function FieldHints() {
  useEffect(() => {
    let batch = false, n = 0;
    const invalid = (e) => {
      const el = e.target;
      e.preventDefault();
      clear(el);
      const group = el.closest("[role=group]");
      if (group?.nextElementSibling?.matches(".field-error")) return; // one message per group
      const note = document.createElement("span");
      note.id = `hint-${++n}-${Date.now()}`;
      note.className = "field-error";
      note.setAttribute("role", "alert");
      note.textContent = hintFor(el);
      noteAfter(el).insertAdjacentElement("afterend", note);
      el.dataset.hint = note.id;
      el.setAttribute("aria-invalid", "true");
      el.setAttribute("aria-describedby", note.id);
      if (!batch) {
        batch = true;
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        setTimeout(() => { batch = false; }, 0);
      }
    };
    const change = (e) => {
      const el = e.target;
      if (!el.setCustomValidity) return;
      // Spaces alone do not count as an answer.
      if (el.required && /^(text|search|tel|textarea)$/.test(el.type)) el.setCustomValidity(el.value && !el.value.trim() ? "blank" : "");
      clear(el);
      const group = el.closest?.("[role=group]");
      if (group) group.querySelectorAll("[data-hint]").forEach(clear);
    };
    document.addEventListener("invalid", invalid, true);
    document.addEventListener("input", change, true);
    document.addEventListener("change", change, true);
    return () => {
      document.removeEventListener("invalid", invalid, true);
      document.removeEventListener("input", change, true);
      document.removeEventListener("change", change, true);
    };
  }, []);
  return null;
}
