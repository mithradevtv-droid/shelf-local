"use client";

import { useState } from "react";

const SIZES = [["0.9", "Small"], ["1", "Normal"], ["1.15", "Large"], ["1.3", "Very large"], ["1.5", "Huge"]];

// Saved on this device only, so each phone or PC can have its own setting.
export function applyDisplay() {
  try {
    document.documentElement.style.setProperty("zoom", localStorage.getItem("shelf-size") || "1");
    document.documentElement.classList.toggle("bold-text", localStorage.getItem("shelf-bold") === "1");
  } catch {}
}

function read(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function DisplaySettings() {
  const [size, setSize] = useState(() => read("shelf-size", "1"));
  const [bold, setBold] = useState(() => read("shelf-bold", "0") === "1");

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {}
    applyDisplay();
  }

  return (
    <section className="dashboard-panel">
      <h2>Display</h2>
      <p>Changes apply at once, on this device.</p>
      <div className="returns-form">
        <label className="fld">
          <span>Text size</span>
          <select value={size} onChange={(e) => { setSize(e.target.value); save("shelf-size", e.target.value); }}>
            {SIZES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={bold} onChange={(e) => { setBold(e.target.checked); save("shelf-bold", e.target.checked ? "1" : "0"); }} /> Bold text
        </label>
      </div>
    </section>
  );
}