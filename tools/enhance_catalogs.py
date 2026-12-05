#!/usr/bin/env python3
“””
MedOrbits Animated Catalog & Hero Enhancement Tool
=================================================
Python 3.10+ | beautifulsoup4 >= 4.12.3

Dry run:
    python tools/enhance_catalogs.py —root .

Apply safely:
    python tools/enhance_catalogs.py —root . —apply —backup

Other options:
    —no-auto-slide
    —interval 6000
    —include-hidden
    —report reports/catalog-enhancement-report.json

The script is conservative and idempotent: already-enhanced sections are
not wrapped again. Existing content is retained wherever possible.
“””

from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile

try:
    from bs4 import BeautifulSoup, Tag
except ImportError:
    print(
        “Missing dependency: beautifulsoup4\n”
        “Install with: python -m pip install ‘beautifulsoup4>=4.12.3’”,
        file=sys.stderr,
    )
    raise SystemExit(2)


VERSION = “2.1.0”

EXCLUDED_DIRS = {
    “.git”, “.hg”, “.svn”, “.venv”, “venv”, “node_modules”, “vendor”,
    “__pycache__”, “.next”, “.nuxt”, “dist”, “build”, “coverage”,
    “playwright-report”, “test-results”, “.medorbits-backups”,
}
TEMPLATE_DIRS = {
    “templates”, “template”, “_templates”, “_template”,
    “html-templates”, “page-templates”,
}
EXCLUDED_FILES = {
    “template.html”, “template.htm”, “base.html”, “base.htm”,
    “layout.html”, “layout.htm”, “master.html”, “master.htm”,
}

CATALOG_RE = re.compile(
    r”(catalog|catalogue|collection|showcase|course[-_ ]list|course[-_ ]grid|”
    r”college[-_ ]list|college[-_ ]grid|program[-_ ]list|program[-_ ]grid|”
    r”category[-_ ]grid|explore[-_ ]section|featured[-_ ]courses|”
    r”featured[-_ ]colleges|resource[-_ ]grid|service[-_ ]grid|”
    r”product[-_ ]grid|destination[-_ ]grid)”,
    re.I,
)
CARD_RE = re.compile(
    r”(card|tile|catalog[-_ ]item|catalog[-_ ]card|course[-_ ]item|”
    r”college[-_ ]item|service[-_ ]item|category[-_ ]item|”
    r”product[-_ ]item|destination[-_ ]item)”,
    re.I,
)
HERO_RE = re.compile(r”(^|[-_\s])(hero|masthead|banner-header)([-_\s]|$)”, re.I)

CSS_PATH = Path(“assets/css/catalog-motion.css”)
JS_PATH = Path(“assets/js/catalog-motion.js”)
DEFAULT_REPORT = Path(“reports/catalog-enhancement-report.json”)
BACKUP_DIR = Path(“.medorbits-backups”)

EMOJIS = (“✨”, “🎓”, “🌟”, “📚”, “🚀”, “💫”, “🌍”, “🧭”)

CSS_CONTENT = r”””
/* MedOrbits Animated Catalog System — 2.1.0 */
:root {
  —mo-ink: #18283c;
  —mo-accent: #b88a55;
  —mo-radius: 22px;
  —mo-card-gap: 18px;
  —mo-motion-duration: 550ms;
  —mo-shadow: 0 18px 48px rgba(22,36,54,.16);
}
.mo-catalog-enhanced {
  position: relative; isolation: isolate; margin-block: clamp(2rem,5vw,5rem);
  padding: clamp(1rem,3vw,2.5rem); overflow: hidden; border-radius: 28px;
  background:
    radial-gradient(circle at 8% 12%,rgba(220,188,140,.24),transparent 36%),
    radial-gradient(circle at 95% 85%,rgba(120,151,175,.17),transparent 36%),
    linear-gradient(135deg,#f6efe7,#e9edf0 55%,#f3e7da);
}
.mo-catalog-enhanced::before {
  content:””; position:absolute; inset:-60%; z-index:-1; pointer-events:none;
  background:conic-gradient(from 0deg,transparent,rgba(184,138,85,.10),
    transparent 32%,rgba(111,144,170,.10),transparent 65%);
  animation:mo-background-orbit 32s linear infinite;
}
.mo-catalog-title {
  margin:0 0 .8rem; color:var(—mo-ink); text-align:center;
  font-size:clamp(1.65rem,4vw,3rem); font-weight:850; line-height:1.13;
  letter-spacing:-.045em; text-wrap:balance;
  animation:mo-heading-arrive 800ms both;
}
.mo-catalog-description {
  max-width:680px; margin:.8rem auto 1.8rem; color:#526174;
  text-align:center; font-size:clamp(.94rem,1.6vw,1.12rem); line-height:1.8;
}
.mo-catalog-viewport { width:100%; overflow:hidden; border-radius:var(—mo-radius); touch-action:pan-y pinch-zoom; }
.mo-catalog-track {
  display:flex; align-items:stretch; transform:translate3d(0,0,0);
  transition:transform var(—mo-motion-duration) cubic-bezier(.2,.75,.25,1);
  will-change:transform;
}
.mo-catalog-page { box-sizing:border-box; flex:0 0 100%; min-width:0; padding:5px; }
.mo-catalog-grid {
  display:grid; grid-template-columns:repeat(2,minmax(0,1fr));
  gap:var(—mo-card-gap); align-items:stretch;
}
.mo-catalog-card {
  position:relative; display:flex; min-width:0; aspect-ratio:1/1;
  flex-direction:column; justify-content:flex-end; overflow:hidden;
  border:1px solid rgba(255,255,255,.65); border-radius:var(—mo-radius);
  background:linear-gradient(145deg,#e4d2bc,#c4d5de 56%,#dcd1e5);
  box-shadow:0 8px 24px rgba(25,40,60,.08); color:var(—mo-ink);
  text-decoration:none; isolation:isolate; transform:translateZ(0);
  transition:transform 320ms ease,box-shadow 320ms ease,border-color 320ms ease;
}
.mo-catalog-card:nth-child(4n+2){background:linear-gradient(145deg,#e8d5c9,#c9d9d3);}
.mo-catalog-card:nth-child(4n+3){background:linear-gradient(145deg,#d5d9ed,#e8d5c9);}
.mo-catalog-card:nth-child(4n+4){background:linear-gradient(145deg,#d6e3e5,#ead9b9);}
.mo-catalog-card::before {
  content:””; position:absolute; inset:0; z-index:-1; opacity:.72;
  background:linear-gradient(180deg,transparent 24%,rgba(20,34,49,.78));
}
.mo-catalog-card:hover,.mo-catalog-card:focus-visible {
  z-index:2; transform:translateY(-5px) scale(1.012);
  box-shadow:var(—mo-shadow); border-color:rgba(184,138,85,.8);
}
.mo-catalog-card:focus-visible{outline:3px solid #77552e;outline-offset:4px;}
.mo-catalog-card img,.mo-catalog-card picture,.mo-catalog-card video {
  position:absolute; inset:0; z-index:-2; width:100%; height:100%; object-fit:cover;
}
.mo-catalog-card img{transition:transform 650ms cubic-bezier(.2,.75,.25,1);}
.mo-catalog-card:hover img{transform:scale(1.07);}
.mo-catalog-card-content {position:relative;z-index:1;padding:clamp(.75rem,2.2vw,1.4rem);color:#fff;}
.mo-catalog-card h3,.mo-catalog-card h4 {
  margin:0;font-size:clamp(.98rem,2.2vw,1.45rem);font-weight:800;
  line-height:1.25;letter-spacing:-.025em;overflow-wrap:anywhere;text-wrap:balance;
}
.mo-catalog-card p {
  display:-webkit-box;margin:.45rem 0 0;overflow:hidden;color:rgba(255,255,255,.92);
  font-size:clamp(.76rem,1.4vw,.94rem);line-height:1.5;
  -webkit-box-orient:vertical;-webkit-line-clamp:2;
}
.mo-card-icon {
  display:inline-grid;place-items:center;width:2.7rem;height:2.7rem;
  margin-bottom:.8rem;border:1px solid rgba(255,255,255,.5);
  border-radius:50%;background:rgba(255,255,255,.2);font-size:1.35rem;
  backdrop-filter:blur(8px);
}
.mo-catalog-controls {
  display:flex;flex-wrap:wrap;align-items:center;justify-content:center;
  gap:.85rem;margin-top:1.4rem;
}
.mo-catalog-button {
  display:inline-flex;min-width:44px;min-height:44px;align-items:center;
  justify-content:center;padding:.65rem .9rem;border:1px solid rgba(24,40,60,.18);
  border-radius:999px;background:rgba(255,255,255,.75);color:var(—mo-ink);
  font:inherit;font-weight:700;cursor:pointer;transition:background 200ms,transform 200ms;
}
.mo-catalog-button:hover{transform:translateY(-2px);background:#fff;}
.mo-catalog-button:focus-visible{outline:3px solid #77552e;outline-offset:3px;}
.mo-catalog-dots{display:flex;align-items:center;justify-content:center;gap:.5rem;}
.mo-catalog-dot {
  width:10px;height:10px;padding:0;border:0;border-radius:999px;
  background:#9ba7b1;cursor:pointer;transition:width 220ms,background 220ms;
}
.mo-catalog-dot[aria-current=“true”]{width:27px;background:var(—mo-ink);}
.mo-hero-enhanced{position:relative;isolation:isolate;overflow:hidden;}
.mo-hero-enhanced .mo-hero-emoji {
  position:absolute;z-index:0;top:var(—mo-emoji-top,18%);left:var(—mo-emoji-left,78%);
  pointer-events:none;user-select:none;font-size:clamp(1.5rem,3.5vw,3.4rem);
  opacity:.65;filter:drop-shadow(0 8px 16px rgba(20,34,49,.12));
  animation:mo-float 6s ease-in-out infinite;
}
.mo-hero-enhanced h1{position:relative;z-index:1;text-wrap:balance;animation:mo-heading-arrive 900ms both;}
.mo-hero-enhanced p{position:relative;z-index:1;animation:mo-fade-up 900ms 150ms both;}
@keyframes mo-background-orbit{to{transform:rotate(360deg);}}
@keyframes mo-heading-arrive{from{opacity:0;transform:translateY(20px);}to{opacity:1;transform:translateY(0);}}
@keyframes mo-fade-up{from{opacity:0;transform:translateY(16px);}to{opacity:1;transform:translateY(0);}}
@keyframes mo-float{0%,100%{transform:translate3d(0,0,0) rotate(-7deg);}50%{transform:translate3d(0,-17px,0) rotate(7deg);}}
@media(max-width:480px){
  .mo-catalog-enhanced{padding:.8rem;border-radius:18px;}
  .mo-catalog-grid{gap:10px;}
  .mo-catalog-card{border-radius:15px;}
  .mo-catalog-card-content{padding:.7rem;}
  .mo-card-icon{width:2rem;height:2rem;margin-bottom:.45rem;font-size:1rem;}
}
@media(prefers-reduced-motion:reduce){
  .mo-catalog-enhanced::before,.mo-catalog-title,.mo-hero-enhanced .mo-hero-emoji,
  .mo-hero-enhanced h1,.mo-hero-enhanced p{animation:none!important;}
  .mo-catalog-track,.mo-catalog-card,.mo-catalog-card img,
  .mo-catalog-button,.mo-catalog-dot{transition:none!important;}
}
“””.strip() + “\n”

JS_CONTENT = r”””
/* MedOrbits Animated Catalog System — 2.1.0 */
(() => {
  “use strict”;
  const SELECTOR = “[data-mo-catalog]”;
  const reduced = window.matchMedia(“(prefers-reduced-motion: reduce)”);
  const initialized = new WeakSet();

  function init(root) {
    if (initialized.has(root)) return;
    const track = root.querySelector(“.mo-catalog-track”);
    const pages = [...root.querySelectorAll(“.mo-catalog-page”)];
    const prev = root.querySelector(“[data-mo-previous]”);
    const next = root.querySelector(“[data-mo-next]”);
    const dots = [...root.querySelectorAll(“[data-mo-dot]”)];
    if (!track || !pages.length) return;
    initialized.add(root);

    let index = 0, timer = null, startX = null;
    const auto = root.dataset.moAutoSlide !== “false”;
    const interval = Math.max(2500, Math.min(Number(root.dataset.moInterval) || 5000, 20000));

    function render(animate = true) {
      track.style.transition = (!animate || reduced.matches) ? “none” : “”;
      track.style.transform = `translate3d(-${index * 100}%,0,0)`;
      pages.forEach((page, i) => {
        const active = i === index;
        page.setAttribute(“aria-hidden”, String(!active));
        page.querySelectorAll(“a,button,input,select,textarea,[tabindex]”).forEach(el => {
          if (!active) {
            if (!el.hasAttribute(“data-mo-old-tabindex”)) {
              el.dataset.moOldTabindex = el.hasAttribute(“tabindex”) ? el.getAttribute(“tabindex”) : “__none__”;
            }
            el.setAttribute(“tabindex”, “-1”);
          } else if (el.hasAttribute(“data-mo-old-tabindex”)) {
            const old = el.dataset.moOldTabindex;
            if (old === “__none__”) el.removeAttribute(“tabindex”);
            else el.setAttribute(“tabindex”, old);
            delete el.dataset.moOldTabindex;
          }
        });
      });
      dots.forEach((dot, i) => {
        dot.setAttribute(“aria-current”, String(i === index));
      });
      if (prev) prev.disabled = pages.length < 2;
      if (next) next.disabled = pages.length < 2;
    }
    function goTo(value) {
      index = (value + pages.length) % pages.length;
      render();
    }
    function stop() {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
    }
    function start() {
      stop();
      if (!auto || reduced.matches || pages.length < 2 || document.hidden) return;
      timer = window.setInterval(() => goTo(index + 1), interval);
    }
    prev?.addEventListener(“click”, () => { goTo(index - 1); start(); });
    next?.addEventListener(“click”, () => { goTo(index + 1); start(); });
    dots.forEach((dot, i) => dot.addEventListener(“click”, () => { goTo(i); start(); }));
    root.addEventListener(“pointerenter”, stop);
    root.addEventListener(“pointerleave”, start);
    root.addEventListener(“focusin”, stop);
    root.addEventListener(“focusout”, e => { if (!root.contains(e.relatedTarget)) start(); });
    root.addEventListener(“keydown”, e => {
      if (e.key === “ArrowLeft”) { goTo(index - 1); start(); }
      if (e.key === “ArrowRight”) { goTo(index + 1); start(); }
    });
    root.addEventListener(“pointerdown”, e => { startX = e.clientX; }, {passive:true});
    root.addEventListener(“pointercancel”, () => { startX = null; }, {passive:true});
    root.addEventListener(“pointerup”, e => {
      if (startX === null) return;
      const delta = e.clientX - startX;
      startX = null;
      if (Math.abs(delta) > 55) { goTo(index + (delta < 0 ? 1 : -1)); start(); }
    }, {passive:true});
    document.addEventListener(“visibilitychange”, () => document.hidden ? stop() : start());
    const motionChanged = () => { render(false); start(); };
    if (reduced.addEventListener) reduced.addEventListener(“change”, motionChanged);
    else if (reduced.addListener) reduced.addListener(motionChanged);
    render(false);
    start();
  }

  function boot() {
    document.querySelectorAll(SELECTOR).forEach(init);
  }
  if (document.readyState === “loading”) {
    document.addEventListener(“DOMContentLoaded”, boot, {once:true});
  } else boot();
})();
“””.strip() + “\n”


@dataclass
class PageResult:
    path: str
    status: str
    catalogs_found: int = 0
    catalogs_enhanced: int = 0
    cards_found: int = 0
    hero_enhanced: bool = False
    backup: str | None = None
    reason: str | None = None
    before_sha256: str | None = None
    after_sha256: str | None = None


def digest(text: str) -> str:
    return hashlib.sha256(text.encode(“utf-8”)).hexdigest()


def classes(tag: Tag) -> str:
    value = tag.get(“class”, [])
    return “ “.join(value if isinstance(value, list) else str(value).split())


def identity(tag: Tag) -> str:
    return “ “.join(str(tag.get(k, “”)) for k in (“id”, “data-section”, “aria-label”)) + “ “ + classes(tag)


def excluded_path(path: Path, root: Path) -> bool:
    try:
        rel = path.relative_to(root)
    except ValueError:
        return True
    if any(p.lower() in TEMPLATE_DIRS for p in rel.parts[:-1]):
        return True
    if path.name.lower() in EXCLUDED_FILES:
        return True
    stem = path.stem.lower()
    return stem in {“template”, “base”, “layout”, “master”} or stem.endswith((“.template”, “.tmpl”, “.layout”))


def discover_html(root: Path, include_hidden: bool) -> list[Path]:
    found = []
    for current, dirs, files in os.walk(root, followlinks=False):
        current_path = Path(current)
        dirs[:] = sorted(
            d for d in dirs
            if d.lower() not in EXCLUDED_DIRS | TEMPLATE_DIRS
            and not (current_path / d).is_symlink()
            and (include_hidden or not d.startswith(“.”))
        )
        for filename in sorted(files):
            path = current_path / filename
            if path.suffix.lower() in {“.html”, “.htm”} and not path.is_symlink() and path.is_file():
                if not excluded_path(path, root):
                    found.append(path)
    return sorted(found)


def find_hero(soup: BeautifulSoup) -> Tag | None:
    candidates = [
        t for t in soup.find_all([“header”, “section”, “div”, “main”])
        if HERO_RE.search(identity(t)) and t.get(“data-mo-hero”) != “true”
    ]
    if not candidates:
        candidates = [
            t for t in soup.find_all(“header”)
            if t.find(“h1”) and t.get(“data-mo-hero”) != “true”
        ]
    return min(candidates, key=lambda t: len(list(t.descendants))) if candidates else None


def find_catalog_candidates(soup: BeautifulSoup, hero: Tag | None) -> list[Tag]:
    all_elements = list(soup.find_all(True))
    hero_index = all_elements.index(hero) if hero in all_elements else -1
    candidates = []
    for tag in soup.find_all([“section”, “div”, “article”]):
        if tag.has_attr(“data-mo-catalog”):
            continue
        if tag.find_parent(attrs={“data-mo-catalog”: True}):
            continue
        if hero is not None:
            try:
                if all_elements.index(tag) <= hero_index:
                    continue
            except ValueError:
                continue
        if not CATALOG_RE.search(identity(tag)):
            continue
        if any(
            isinstance(parent, Tag)
            and parent.name in {“section”, “div”, “article”}
            and CATALOG_RE.search(identity(parent))
            for parent in tag.parents
        ):
            continue
        candidates.append(tag)
    return candidates


def find_cards(section: Tag) -> list[Tag]:
    candidates = []
    for tag in section.find_all([“article”, “li”, “a”, “div”, “figure”]):
        if tag.find_parent(attrs={“data-mo-catalog”: True}):
            continue
        if CARD_RE.search(identity(tag)) and tag.find([“h2”, “h3”, “h4”, “h5”, “img”, “picture”]):
            candidates.append(tag)

    selected = []
    for candidate in candidates:
        if any(parent in selected for parent in candidate.parents):
            continue
        selected.append(candidate)
    if len(selected) >= 2:
        return selected

    fallback = []
    for child in section.find_all(recursive=False):
        if not isinstance(child, Tag) or child.name in {“h1”, “h2”, “h3”, “p”, “script”, “style”, “nav”}:
            continue
        if child.find([“h2”, “h3”, “h4”, “h5”, “img”, “picture”]):
            fallback.append(child)
    return fallback if len(fallback) >= 2 else []


def section_heading(section: Tag) -> str:
    # Prefer headings outside identified card wrappers.
    for heading in section.find_all([“h2”, “h3”]):
        if not any(CARD_RE.search(identity(p)) for p in heading.parents if isinstance(p, Tag)):
            text = heading.get_text(“ “, strip=True)
            if text:
                return text
    label = section.get(“aria-label”)
    if isinstance(label, str) and label.strip():
        return label.strip()
    return re.sub(r”[-_]+”, “ “, str(section.get(“id”) or “Explore our collection”)).title()


def add_class(tag: Tag, class_name: str) -> None:
    current = tag.get(“class”, [])
    if isinstance(current, str):
        current = current.split()
    if class_name not in current:
        tag[“class”] = current + [class_name]


def prepare_card(soup: BeautifulSoup, card: Tag) -> None:
    add_class(card, “mo-catalog-card”)
    if not card.find(class_=“mo-catalog-card-content”):
        content = soup.new_tag(“div”)
        content[“class”] = [“mo-catalog-card-content”]
        for child in list(card.contents):
            if isinstance(child, Tag) and child.name in {“img”, “picture”, “video”, “source”, “script”}:
                continue
            content.append(child.extract())
        card.append(content)

    if not card.find([“img”, “picture”, “video”]) and not card.find(class_=“mo-card-icon”):
        icon = soup.new_tag(“span”)
        icon[“class”] = [“mo-card-icon”]
        icon[“aria-hidden”] = “true”
        seed = hashlib.sha256(card.get_text(“ “, strip=True).encode(“utf-8”)).digest()[0]
        icon.string = EMOJIS[seed % len(EMOJIS)]
        content = card.find(class_=“mo-catalog-card-content”)
        if content:
            content.insert(0, icon)


def enhance_catalog(soup: BeautifulSoup, section: Tag, cards: list[Tag],
                    auto_slide: bool, interval_ms: int) -> int:
    title = section_heading(section)
    add_class(section, “mo-catalog-enhanced”)
    section[“data-mo-catalog”] = “true”
    section[“data-mo-auto-slide”] = “false” if not auto_slide else “true”
    section[“data-mo-interval”] = str(interval_ms)
    section[“role”] = section.get(“role”, “region”)
    section[“aria-roledescription”] = “carousel”
    if not section.has_attr(“tabindex”):
        section[“tabindex”] = “0”

    heading = next(
        (h for h in section.find_all([“h2”, “h3”])
         if not any(CARD_RE.search(identity(p)) for p in h.parents if isinstance(p, Tag))),
        None,
    )
    if heading is None:
        heading = soup.new_tag(“h2”)
        heading.string = title
        section.insert(0, heading)
    if not heading.get(“id”):
        heading[“id”] = “mo-heading-“ + hashlib.sha1(title.encode()).hexdigest()[:10]
    add_class(heading, “mo-catalog-title”)
    section[“aria-labelledby”] = heading[“id”]

    # Do not duplicate existing descriptive text. Style the first suitable intro.
    intro = next(
        (p for p in section.find_all(“p”)
         if not any(CARD_RE.search(identity(parent)) for parent in p.parents if isinstance(parent, Tag))
         and p.get_text(“ “, strip=True)),
        None,
    )
    if intro:
        add_class(intro, “mo-catalog-description”)

    viewport = soup.new_tag(“div”, attrs={
        “class”: [“mo-catalog-viewport”],
        “aria-label”: title,
        “aria-live”: “off”,
    })
    track = soup.new_tag(“div”, attrs={“class”: [“mo-catalog-track”]})

    for start in range(0, len(cards), 4):
        subset = cards[start:start + 4]
        page = soup.new_tag(“div”, attrs={
            “class”: [“mo-catalog-page”],
            “role”: “group”,
            “aria-roledescription”: “slide”,
            “aria-label”: f”Items {start + 1} through {start + len(subset)} of {len(cards)}”,
        })
        grid = soup.new_tag(“div”, attrs={“class”: [“mo-catalog-grid”]})
        for card in subset:
            card.extract()
            prepare_card(soup, card)
            grid.append(card)
        page.append(grid)
        track.append(page)

    viewport.append(track)
    # Insert after intro if present; otherwise after the heading.
    (intro or heading).insert_after(viewport)

    controls = soup.new_tag(“div”, attrs={
        “class”: [“mo-catalog-controls”],
        “aria-label”: “Catalog navigation”,
    })
    previous = soup.new_tag(“button”, attrs={
        “type”: “button”, “class”: [“mo-catalog-button”],
        “data-mo-previous”: “”, “aria-label”: “Previous catalog page”,
    })
    previous.string = “←”
    dots = soup.new_tag(“div”, attrs={
        “class”: [“mo-catalog-dots”], “role”: “group”, “aria-label”: “Choose catalog page”,
    })
    page_count = (len(cards) + 3) // 4
    for i in range(page_count):
        dot = soup.new_tag(“button”, attrs={
            “type”: “button”, “class”: [“mo-catalog-dot”],
            “data-mo-dot”: str(i), “aria-label”: f”Go to catalog page {i + 1}”,
            “aria-current”: “true” if i == 0 else “false”,
        })
        dots.append(dot)
    following = soup.new_tag(“button”, attrs={
        “type”: “button”, “class”: [“mo-catalog-button”],
        “data-mo-next”: “”, “aria-label”: “Next catalog page”,
    })
    following.string = “→”
    controls.extend([previous, dots, following])
    viewport.insert_after(controls)
    return len(cards)


def enhance_hero(soup: BeautifulSoup, hero: Tag | None) -> bool:
    if hero is None:
        return False
    add_class(hero, “mo-hero-enhanced”)
    hero[“data-mo-hero”] = “true”
    heading = hero.find(“h1”)
    if heading:
        heading[“data-mo-reveal”] = “true”
    if hero.find(class_=“mo-hero-emoji”):
        return True
    for i, emoji in enumerate(EMOJIS[:3]):
        item = soup.new_tag(“span”, attrs={
            “class”: [“mo-hero-emoji”], “aria-hidden”: “true”,
            “style”: f”—mo-emoji-top:{16 + i * 23}%;—mo-emoji-left:{76 - i * 17}%;”,
        })
        item.string = emoji
        hero.append(item)
    return True


def relative_url(html_path: Path, asset: Path) -> str:
    return os.path.relpath(asset, start=html_path.parent).replace(os.sep, “/“)


def inject_assets(soup: BeautifulSoup, html_path: Path) -> None:
    if soup.html is None:
        html = soup.new_tag(“html”)
        for node in list(soup.contents):
            html.append(node.extract())
        soup.append(html)
    if soup.head is None:
        soup.html.insert(0, soup.new_tag(“head”))
    head = soup.head
    css_url = relative_url(html_path, CSS_PATH)
    js_url = relative_url(html_path, JS_PATH)

    css_exists = any(
        “stylesheet” in (link.get(“rel”, []) if isinstance(link.get(“rel”, []), list)
                         else str(link.get(“rel”, “”)).split())
        and (“catalog-motion.css” in str(link.get(“href”, “”)) or link.get(“href”) == css_url)
        for link in head.find_all(“link”, href=True)
    )
    if not css_exists:
        head.append(soup.new_tag(“link”, rel=“stylesheet”, href=css_url,
                                 attrs={“data-mo-asset”: “catalog-motion”}))

    js_exists = any(
        “catalog-motion.js” in str(script.get(“src”, “”)) or script.get(“src”) == js_url
        for script in soup.find_all(“script”, src=True)
    )
    if not js_exists:
        script = soup.new_tag(“script”, src=js_url, defer=True,
                              attrs={“data-mo-asset”: “catalog-motion”})
        (soup.body or soup.html).append(script)


def atomic_write(path: Path, content: str, mode: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + “.”, suffix=“.tmp”, dir=path.parent)
    temp = Path(temp_name)
    try:
        with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“\n”) as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        if mode is not None:
            os.chmod(temp, mode)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def backup_file(source: Path, root: Path, backup_root: Path) -> Path:
    destination = backup_root / source.relative_to(root)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        stamp = datetime.now(timezone.utc).strftime(“%Y%m%dT%H%M%S%fZ”)
        destination = destination.with_name(destination.name + “.” + stamp + “.bak”)
    shutil.copy2(source, destination)
    return destination


def transform(path: Path, root: Path, auto: bool, interval: int,
              apply: bool, backup: bool, backup_root: Path) -> PageResult:
    result = PageResult(path=str(path.relative_to(root)), status=“skipped”)
    try:
        original = path.read_text(encoding=“utf-8-sig”)
    except (OSError, UnicodeError) as exc:
        result.status, result.reason = “failed”, f”Cannot read UTF-8 HTML: {exc}”
        return result
    result.before_sha256 = digest(original)
    soup = BeautifulSoup(original, “html.parser”)
    hero = find_hero(soup)
    catalogs = find_catalog_candidates(soup, hero)
    result.catalogs_found = len(catalogs)

    for section in catalogs:
        cards = find_cards(section)
        if len(cards) < 2:
            continue
        try:
            count = enhance_catalog(soup, section, cards, auto, interval)
            result.catalogs_enhanced += 1
            result.cards_found += count
        except Exception as exc:
            result.status, result.reason = “failed”, f”Catalog transformation failed: {exc}”
            return result

    result.hero_enhanced = enhance_hero(soup, hero)
    if not result.catalogs_enhanced and not result.hero_enhanced:
        result.reason = “No safe hero or catalog transformation found.”
        return result

    inject_assets(soup, path)
    updated = str(soup)
    result.after_sha256 = digest(updated)
    if updated == original:
        result.status, result.reason = “unchanged”, “Page already has the requested enhancements.”
        return result
    if not apply:
        result.status, result.reason = “dry-run”, “Changes proposed; rerun with —apply to write.”
        return result

    try:
        if backup:
            result.backup = str(backup_file(path, root, backup_root))
        atomic_write(path, updated, path.stat().st_mode)
        result.status, result.reason = “updated”, “HTML enhanced successfully.”
    except OSError as exc:
        result.status, result.reason = “failed”, f”Could not safely write page: {exc}”
    return result


def validate_assets(root: Path, apply: bool) -> None:
    “””Refuse to overwrite unrelated files before any HTML page is changed.”””
    if not apply:
        return
    for relative, content in ((CSS_PATH, CSS_CONTENT), (JS_PATH, JS_CONTENT)):
        path = root / relative
        if not path.exists():
            continue
        try:
            current = path.read_text(encoding=“utf-8”)
        except (OSError, UnicodeError) as exc:
            raise RuntimeError(f”Cannot inspect existing asset {path}: {exc}”) from exc
        if current != content and “MedOrbits Animated Catalog System” not in current:
            raise RuntimeError(
                f”Refusing to overwrite unrelated asset: {path}. “
                “Rename it or review it manually before running —apply.”
            )


def write_assets(root: Path, apply: bool) -> list[str]:
    planned = []
    for relative, content in ((CSS_PATH, CSS_CONTENT), (JS_PATH, JS_CONTENT)):
        path = root / relative
        planned.append(relative.as_posix())
        if apply:
            if not path.exists() or path.read_text(encoding=“utf-8”) != content:
                atomic_write(path, content, path.stat().st_mode if path.exists() else None)
    return planned


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=“Safely enhance MedOrbits HTML catalogs and hero sections.”)
    parser.add_argument(“—root”, type=Path, default=Path.cwd(), help=“Repository root (default: current directory).”)
    parser.add_argument(“—apply”, action=“store_true”, help=“Write changes. Default is dry-run.”)
    parser.add_argument(“—backup”, action=“store_true”, help=“Back up each HTML page before modifying it.”)
    parser.add_argument(“—no-auto-slide”, action=“store_true”, help=“Disable automatic carousel rotation.”)
    parser.add_argument(“—interval”, type=int, default=5000, help=“Carousel interval in ms (2500–20000).”)
    parser.add_argument(“—report”, type=Path, default=DEFAULT_REPORT, help=“JSON report path, relative to root.”)
    parser.add_argument(“—include-hidden”, action=“store_true”, help=“Include hidden directories (excluded system/dependency dirs remain excluded).”)
    parser.add_argument(“—version”, action=“version”, version=f”%(prog)s {VERSION}”)
    args = parser.parse_args()
    if not 2500 <= args.interval <= 20000:
        parser.error(“—interval must be between 2500 and 20000 milliseconds.”)
    return args


def main() -> int:
    args = parse_args()
    try:
        root = args.root.resolve(strict=True)
    except OSError as exc:
        print(f”ERROR: Repository root does not exist: {exc}”, file=sys.stderr)
        return 2
    if not root.is_dir():
        print(“ERROR: —root must point to a directory.”, file=sys.stderr)
        return 2

    report_path = args.report if args.report.is_absolute() else root / args.report
    report_path = report_path.resolve()
    try:
        validate_assets(root, args.apply)
    except RuntimeError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    files = discover_html(root, args.include_hidden)
    print(f”MedOrbits Catalog Enhancer {VERSION}”)
    print(f”Repository: {root}”)
    print(f”Mode: {‘APPLY’ if args.apply else ‘DRY RUN’}”)
    print(f”Eligible HTML pages: {len(files)}”)
    if not files:
        print(“No eligible HTML pages found.”)
        return 0

    backup_root = root / BACKUP_DIR
    results = []
    for i, path in enumerate(files, 1):
        result = transform(path, root, not args.no_auto_slide, args.interval,
                           args.apply, args.backup, backup_root)
        results.append(result)
        print(f”[{i}/{len(files)}] {result.status.upper():9} {result.path}”)
        if result.reason:
            print(f”    {result.reason}”)
        if result.catalogs_enhanced:
            print(f”    Catalogs: {result.catalogs_enhanced}; cards: {result.cards_found}”)

    changed = any(r.status in {“updated”, “dry-run”} for r in results)
    assets = write_assets(root, args.apply) if changed else []
    for asset in assets:
        print(f”[{‘READY’ if args.apply else ‘PLANNED’}] {asset}”)

    report = {
        “tool”: “MedOrbits Animated Catalog Enhancer”,
        “version”: VERSION,
        “timestamp_utc”: datetime.now(timezone.utc).isoformat(),
        “repository_root”: str(root),
        “mode”: “apply” if args.apply else “dry-run”,
        “auto_slide”: not args.no_auto_slide,
        “interval_ms”: args.interval,
        “templates_excluded”: True,
        “html_pages_discovered”: len(files),
        “assets”: assets,
        “summary”: {
            “updated”: sum(r.status == “updated” for r in results),
            “dry_run”: sum(r.status == “dry-run” for r in results),
            “skipped”: sum(r.status == “skipped” for r in results),
            “unchanged”: sum(r.status == “unchanged” for r in results),
            “failed”: sum(r.status == “failed” for r in results),
        },
        “pages”: [asdict(r) for r in results],
    }

    if args.apply:
        try:
            atomic_write(report_path, json.dumps(report, indent=2, ensure_ascii=False) + “\n”)
            print(f”\nAudit report: {report_path}”)
        except OSError as exc:
            print(f”ERROR: Could not write audit report: {exc}”, file=sys.stderr)
            return 1
    else:
        print(“\nDry run complete. No HTML pages, assets, or report were written.”)
        print(“Review the proposed changes, then rerun with —apply.”)

    print(“\nSummary”)
    for key, value in report[“summary”].items():
        print(f”{key.replace(‘_’, ‘ ‘).title():12}: {value}”)
    return 1 if report[“summary”][“failed”] else 0


if __name__ == “__main__”:
    raise SystemExit(main())
