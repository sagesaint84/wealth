(() => {
  'use strict';
  function create({document, html, nameInput, selectSuggestion}) {
  let activeIndex = -1;
  let currentSuggestions = [];

  function getDropdown() {
    return nameInput?.parentElement?.querySelector(".stock-suggestions-dropdown");
  }

  function hideSuggestions() {
    const dropdown = getDropdown();
    if (dropdown) {
      dropdown.style.display = "none";
      dropdown.innerHTML = "";
    }
    currentSuggestions = [];
    activeIndex = -1;
  }

  function renderSuggestions(list, isIpo) {
    const dropdown = getDropdown();
    if (!dropdown) return;
    currentSuggestions = list || [];
    activeIndex = -1;
    if (!currentSuggestions.length) {
      dropdown.style.display = "none";
      dropdown.innerHTML = "";
      return;
    }

    dropdown.innerHTML = `
      <div class="stock-suggestions-header">
        <span>${isIpo ? '📦 공모주 종목 검색 결과' : '🔍 종목 검색 결과'} (${currentSuggestions.length})</span>
        <span class="stock-suggestions-hint">선택 시 종목코드/통화 자동 완성</span>
      </div>
      <div class="stock-suggestions-list">
        ${currentSuggestions.map((s, idx) => `
          <div class="stock-suggestion-item" data-index="${idx}">
            <div class="stock-suggestion-left">
              <span class="stock-suggestion-icon">${isIpo ? '📦' : '📈'}</span>
              <strong class="stock-suggestion-name">${html(s.name)}</strong>
            </div>
            <div class="stock-suggestion-right">
              <span class="stock-suggestion-code">${html(s.code)}</span>
              <span class="stock-suggestion-curr">${html(s.currency || 'KRW')}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    dropdown.style.display = "block";

    dropdown.querySelectorAll(".stock-suggestion-item").forEach(itemEl => {
      itemEl.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const idx = Number(itemEl.dataset.index);
        selectSuggestion(currentSuggestions[idx]);
      });
      itemEl.addEventListener("mouseenter", () => {
        activeIndex = Number(itemEl.dataset.index);
        updateHighlight();
      });
    });
  }

  function updateHighlight() {
    const dropdown = getDropdown();
    if (!dropdown) return;
    const items = dropdown.querySelectorAll(".stock-suggestion-item");
    items.forEach((it, idx) => {
      if (idx === activeIndex) {
        it.classList.add("selected");
        it.scrollIntoView({ block: "nearest" });
      } else {
        it.classList.remove("selected");
      }
    });
  }

  function onNameKeydown(e) {
    const dropdown = getDropdown();
    if (!dropdown || dropdown.style.display !== "block" || !currentSuggestions.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % currentSuggestions.length;
      updateHighlight();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
      updateHighlight();
    } else if (e.key === "Enter" || e.key === "Tab") {
      if (activeIndex >= 0 && activeIndex < currentSuggestions.length) {
        e.preventDefault();
        selectSuggestion(currentSuggestions[activeIndex]);
      } else if (currentSuggestions.length === 1 && e.key === "Enter") {
        e.preventDefault();
        selectSuggestion(currentSuggestions[0]);
      }
    } else if (e.key === "Escape") {
      hideSuggestions();
    }
  }

    return Object.freeze({hideSuggestions, renderSuggestions, onNameKeydown});
  }
  window.WealthStockSuggestionView = Object.freeze({create});
})();
