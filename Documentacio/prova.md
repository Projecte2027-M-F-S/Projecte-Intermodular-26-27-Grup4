#!/usr/bin/env python3
"""
MFS Recon & Pentesting Tool - Interfície Gràfica

Funcions:
  - Mòdul 1: Shodan Recon (Consulta d'Host, Serveis i Cerca Inversa amb doble clic)
  - Mòdul 2: Cerca OSINT amb The Harvester (Execució via subprocess en temps real)
  - Mòdul 3: NMAP (Descobriment d'hosts, ports, versions i vulnerabilitats)
  - Mòdul 4: SSH-Audit (Auditoria SSH, vista jeràrquica, BD SQLite i informes JSON)
  - Mòdul 5: Enum4linux (Enumeració SMB/NetBIOS, parseig, BD SQLite i informes JSON)

Requisits:
    pip install shodan pillow ssh-audit
    (Cal tenir 'nmap' i 'enum4linux' instal·lats al sistema i accessibles al PATH)
"""

import ipaddress
import json
import os
import re
import socket
import sqlite3
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime
from urllib.parse import quote
import tkinter as tk
from pathlib import Path
from tkinter import ttk, messagebox, filedialog

import shodan

try:
    from PIL import Image, ImageTk
except ImportError:
    Image = ImageTk = None

COMPANY = "MFS s.l."
BASE_DIR = Path(__file__).resolve().parent
LOGO_PATH = BASE_DIR / "logo.png"
DB_PATH = BASE_DIR / "ssh_audits.db"
DEFAULT_API_KEY = "ATPLXozQQNpM64IUPurWgRcxku3RBMUO"

# ----------------------------- Paleta de colors -----------------------------
BG = "#0a0f1c"         # fons principal profund
SIDEBAR = "#0d1425"    # barra lateral
PANEL = "#121b2e"      # targetes
PANEL_2 = "#1b2740"    # camps / inputs
PANEL_3 = "#16223b"    # files de categoria / hover suau
TERM_BG = "#060a14"    # fons tipus terminal
BORDER = "#1b2640"     # vores subtils
BORDER_HL = "#2c3b5a"  # vores actives
FG = "#eaf0fb"         # text principal
MUTED = "#8c9bb8"      # text secundari
ACCENT = "#38bdf8"     # blau cian vibrant
ACCENT_H = "#7dd3fc"   # hover accent
ACCENT_2 = "#818cf8"   # segon color del degradat
SELECT = "#0e4a73"     # fila / text seleccionat
OK = "#4ade80"
WARN = "#fbbf24"
ERR = "#f87171"

# Tipografies (es resolen en arrencar segons les fonts instal·lades al sistema)
FONT = ("Segoe UI", 10)
FONT_SM = ("Segoe UI", 9)
FONT_B = ("Segoe UI", 10, "bold")
FONT_H2 = ("Segoe UI", 13, "bold")
FONT_T = ("Segoe UI", 18, "bold")
FONT_PAGE = ("Segoe UI", 16, "bold")
FONT_CAP = ("Segoe UI", 8, "bold")
MONO = ("Consolas", 10)


def _first_available(candidates, fallback):
    import tkinter.font as tkfont
    available = {f.lower() for f in tkfont.families()}
    for name in candidates:
        if name.lower() in available:
            return name
    return fallback


def _resolve_fonts():
    """Tria la millor tipografia disponible (Windows, macOS o Linux)."""
    global FONT, FONT_SM, FONT_B, FONT_H2, FONT_T, FONT_PAGE, FONT_CAP, MONO
    ui = _first_available(
        ("Segoe UI Variable Text", "Segoe UI", "Inter", "SF Pro Text", "Helvetica Neue",
         "Noto Sans", "Ubuntu", "Cantarell", "DejaVu Sans"), "Helvetica")
    mono = _first_available(
        ("Cascadia Code", "JetBrains Mono", "Fira Code", "Consolas", "SF Mono", "Menlo",
         "DejaVu Sans Mono", "Liberation Mono", "Courier New"), "Courier")
    FONT = (ui, 10)
    FONT_SM = (ui, 9)
    FONT_B = (ui, 10, "bold")
    FONT_H2 = (ui, 13, "bold")
    FONT_T = (ui, 18, "bold")
    FONT_PAGE = (ui, 16, "bold")
    FONT_CAP = (ui, 8, "bold")
    MONO = (mono, 10)


class MainApp(tk.Tk):
    def __init__(self):
        super().__init__()
        _resolve_fonts()
        self.option_add("*Font", FONT)
        self.title(f"{COMPANY} · Security Audit & Recon Suite")
        self.geometry("1180x780")
        self.minsize(960, 660)
        self.configure(bg=BG)

        self.api_key = tk.StringVar(value=os.environ.get("SHODAN_API_KEY", DEFAULT_API_KEY))
        self.status = tk.StringVar(value="Llest.")
        self.host_banners = {}
        self.nmap_proc = None
        self.enum_proc = None
        self.enum_stop_flag = False
        self.last_ssh_report = None
        self.last_enum_report = None

        self.nav_buttons = {}
        self.pages = {}

        self._init_db()
        self._setup_style()
        self._build_header()
        self._build_statusbar()   # abans del cos: així no desapareix en reduir la finestra
        self._build_main_tabs()

    # ------------------------------ Base de Dades SQLite ------------------------------
    def _init_db(self):
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS ssh_audits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    target TEXT NOT NULL,
                    port INTEGER NOT NULL,
                    banner TEXT,
                    fail_count INTEGER DEFAULT 0,
                    warn_count INTEGER DEFAULT 0,
                    ok_count INTEGER DEFAULT 0,
                    raw_json TEXT NOT NULL
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS enum4linux_audits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    target TEXT NOT NULL,
                    domain TEXT,
                    users_count INTEGER DEFAULT 0,
                    shares_count INTEGER DEFAULT 0,
                    sensitive_count INTEGER DEFAULT 0,
                    raw_json TEXT NOT NULL
                )
            """)
            conn.commit()

    def _save_ssh_audit_db(self, target, port, banner, fails, warns, oks, report_dict):
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                """INSERT INTO ssh_audits
                   (timestamp, target, port, banner, fail_count, warn_count, ok_count, raw_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (ts, target, port, banner, fails, warns, oks, json.dumps(report_dict, ensure_ascii=False))
            )
            conn.commit()

    def _save_enum_audit_db(self, target, domain, users_count, shares_count, sensitive_count, report_dict):
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                """INSERT INTO enum4linux_audits
                   (timestamp, target, domain, users_count, shares_count, sensitive_count, raw_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (ts, target, domain, users_count, shares_count, sensitive_count,
                 json.dumps(report_dict, ensure_ascii=False))
            )
            conn.commit()

    # ------------------------------ Estils ------------------------------
    def _setup_style(self):
        s = ttk.Style(self)
        s.theme_use("clam")
        s.configure(".", background=BG, foreground=FG, font=FONT, focuscolor=BG,
                    bordercolor=BORDER_HL, troughcolor=PANEL)
        s.configure("TFrame", background=BG)
        s.configure("Card.TFrame", background=PANEL)
        s.configure("TLabel", background=BG, foreground=FG)
        s.configure("Card.TLabel", background=PANEL, foreground=FG)
        s.configure("Muted.TLabel", background=PANEL, foreground=MUTED, font=FONT_SM)
        s.configure("Title.TLabel", background=BG, foreground=FG, font=FONT_H2)
        s.configure("Sub.TLabel", background=BG, foreground=MUTED, font=FONT_SM)
        s.configure("Value.TLabel", background=PANEL, foreground=FG, font=FONT_B)

        # Camps de text
        s.configure("TEntry", fieldbackground=PANEL_2, foreground=FG, font=FONT,
                    insertcolor=ACCENT, bordercolor=BORDER_HL, lightcolor=PANEL_2,
                    darkcolor=PANEL_2, padding=(10, 7),
                    selectbackground=SELECT, selectforeground="#ffffff")
        s.map("TEntry",
              bordercolor=[("focus", ACCENT)],
              lightcolor=[("focus", ACCENT)],
              darkcolor=[("focus", ACCENT)],
              fieldbackground=[("disabled", BG)],
              foreground=[("disabled", MUTED)])

        s.configure("TCombobox", fieldbackground=PANEL_2, background=PANEL_2,
                    foreground=FG, darkcolor=PANEL_2, lightcolor=PANEL_2,
                    arrowcolor=ACCENT, bordercolor=BORDER_HL, padding=(10, 6),
                    arrowsize=14, selectbackground=PANEL_2, selectforeground=FG)
        s.map("TCombobox",
              fieldbackground=[("readonly", PANEL_2), ("disabled", BG)],
              foreground=[("readonly", FG), ("disabled", MUTED)],
              background=[("readonly", PANEL_2), ("active", BORDER_HL)],
              arrowcolor=[("disabled", MUTED)],
              selectbackground=[("readonly", PANEL_2)],
              selectforeground=[("readonly", FG)],
              bordercolor=[("focus", ACCENT)],
              lightcolor=[("focus", ACCENT)],
              darkcolor=[("focus", ACCENT)])
        self.option_add("*TCombobox*Listbox.background", PANEL_2)
        self.option_add("*TCombobox*Listbox.foreground", FG)
        self.option_add("*TCombobox*Listbox.selectBackground", ACCENT)
        self.option_add("*TCombobox*Listbox.selectForeground", "#06202e")
        self.option_add("*TCombobox*Listbox.font", FONT)
        self.option_add("*TCombobox*Listbox.borderWidth", 0)

        # Botons (plans, sense relleu 3D)
        s.configure("TButton", background=PANEL_2, foreground=FG, font=FONT_B,
                    padding=(14, 6), borderwidth=1, bordercolor=BORDER_HL,
                    lightcolor=PANEL_2, darkcolor=PANEL_2, focuscolor=PANEL_2)
        s.map("TButton",
              background=[("disabled", PANEL), ("active", BORDER_HL)],
              lightcolor=[("active", BORDER_HL)], darkcolor=[("active", BORDER_HL)],
              foreground=[("disabled", MUTED)])

        s.configure("Accent.TButton", background=ACCENT, foreground="#06202e",
                    font=FONT_B, padding=(18, 8), borderwidth=1, bordercolor=ACCENT,
                    lightcolor=ACCENT, darkcolor=ACCENT, focuscolor=ACCENT)
        s.map("Accent.TButton",
              background=[("disabled", PANEL_2), ("active", ACCENT_H)],
              lightcolor=[("disabled", PANEL_2), ("active", ACCENT_H)],
              darkcolor=[("disabled", PANEL_2), ("active", ACCENT_H)],
              bordercolor=[("disabled", BORDER_HL), ("active", ACCENT_H)],
              foreground=[("disabled", MUTED)])

        s.configure("Secondary.TButton", background=PANEL_2, foreground=FG,
                    font=FONT_B, padding=(14, 8), borderwidth=1, bordercolor=BORDER_HL,
                    lightcolor=PANEL_2, darkcolor=PANEL_2, focuscolor=PANEL_2)
        s.map("Secondary.TButton",
              background=[("disabled", PANEL), ("active", BORDER_HL)],
              lightcolor=[("active", BORDER_HL)], darkcolor=[("active", BORDER_HL)],
              bordercolor=[("active", MUTED)],
              foreground=[("disabled", MUTED)])

        s.configure("Danger.TButton", background="#7f1d1d", foreground="#fecaca",
                    font=FONT_B, padding=(16, 8), borderwidth=1, bordercolor="#991b1b",
                    lightcolor="#7f1d1d", darkcolor="#7f1d1d", focuscolor="#7f1d1d")
        s.map("Danger.TButton",
              background=[("disabled", PANEL_2), ("active", "#dc2626")],
              lightcolor=[("disabled", PANEL_2), ("active", "#dc2626")],
              darkcolor=[("disabled", PANEL_2), ("active", "#dc2626")],
              bordercolor=[("disabled", BORDER_HL), ("active", "#ef4444")],
              foreground=[("disabled", MUTED)])

        # Caselles de verificació
        s.configure("Card.TCheckbutton", background=PANEL, foreground=FG, font=FONT,
                    focuscolor=PANEL, indicatorbackground=PANEL_2,
                    indicatorforeground="#06202e", upperbordercolor=BORDER_HL,
                    lowerbordercolor=BORDER_HL, indicatormargin=(0, 0, 8, 0),
                    padding=(0, 3))
        s.map("Card.TCheckbutton",
              background=[("active", PANEL)],
              foreground=[("disabled", MUTED)],
              indicatorbackground=[("disabled", BG), ("selected", ACCENT),
                                   ("!selected", PANEL_2)],
              indicatorforeground=[("disabled", MUTED), ("selected", "#06202e")])

        # Pestanyes
        s.configure("TNotebook", background=BG, borderwidth=0, tabmargins=(0, 0, 0, 6))
        s.layout("TNotebook.Tab", [("Notebook.tab", {"sticky": "nswe", "children": [
            ("Notebook.padding", {"side": "top", "sticky": "nswe", "children": [
                ("Notebook.label", {"side": "top", "sticky": ""})]})]})])
        s.configure("TNotebook.Tab", background=PANEL, foreground=MUTED,
                    padding=(20, 9), font=FONT_B, borderwidth=1, bordercolor=BORDER,
                    lightcolor=PANEL, darkcolor=PANEL)
        s.map("TNotebook.Tab",
              background=[("selected", PANEL_2), ("active", PANEL_3)],
              foreground=[("selected", ACCENT), ("active", FG)],
              lightcolor=[("selected", ACCENT)],
              darkcolor=[("selected", PANEL_2)],
              bordercolor=[("selected", BORDER_HL)])

        # Taules
        s.configure("Treeview", background=PANEL, fieldbackground=PANEL,
                    foreground=FG, rowheight=32, borderwidth=0, font=FONT)
        s.layout("Treeview", [("Treeview.treearea", {"sticky": "nswe"})])
        s.configure("Treeview.Heading", background=PANEL_2, foreground=ACCENT,
                    font=FONT_B, relief="flat", padding=(10, 9), borderwidth=0,
                    bordercolor=BORDER, lightcolor=PANEL_2, darkcolor=PANEL_2)
        s.map("Treeview",
              background=[("selected", SELECT)],
              foreground=[("selected", "#ffffff")])
        s.map("Treeview.Heading", background=[("active", BORDER_HL)])

        # Barres de desplaçament fines i sense fletxes
        for orient, sticky in (("Vertical", "ns"), ("Horizontal", "ew")):
            style = f"{orient}.TScrollbar"
            s.layout(style, [(f"{orient}.Scrollbar.trough", {"sticky": sticky, "children": [
                (f"{orient}.Scrollbar.thumb", {"expand": "1", "sticky": "nswe"})]})])
            s.configure(style, background=BORDER_HL, troughcolor=PANEL, bordercolor=PANEL,
                        lightcolor=BORDER_HL, darkcolor=BORDER_HL, relief="flat",
                        width=10, gripcount=0)
            s.map(style,
                  background=[("pressed", ACCENT), ("active", MUTED)],
                  lightcolor=[("pressed", ACCENT), ("active", MUTED)],
                  darkcolor=[("pressed", ACCENT), ("active", MUTED)])
        s.configure("Term.Vertical.TScrollbar", troughcolor=TERM_BG, bordercolor=TERM_BG)

        # Cursor de mà sobre botons i caselles actius
        def _hand(event):
            try:
                event.widget.configure(
                    cursor="arrow" if event.widget.instate(["disabled"]) else "hand2")
            except tk.TclError:
                pass

        def _arrow(event):
            try:
                event.widget.configure(cursor="")
            except tk.TclError:
                pass

        for cls in ("TButton", "TCheckbutton"):
            self.bind_class(cls, "<Enter>", _hand, add="+")
            self.bind_class(cls, "<Leave>", _arrow, add="+")

    # ------------------------------ Helpers UI ------------------------------
    def _make_card(self, parent, pady=(0, 12)):
        outer = tk.Frame(parent, bg=PANEL, highlightbackground=BORDER_HL,
                         highlightthickness=1, bd=0)
        outer.pack(fill="x", pady=pady)
        inner = tk.Frame(outer, bg=PANEL)
        inner.pack(fill="x", padx=18, pady=14)
        return outer, inner

    def _make_page_header(self, parent, title, subtitle):
        hdr = tk.Frame(parent, bg=BG)
        hdr.pack(fill="x", pady=(0, 14))
        tk.Frame(hdr, bg=ACCENT, width=4).pack(side="left", fill="y", padx=(0, 12))
        txt = tk.Frame(hdr, bg=BG)
        txt.pack(side="left", fill="x", expand=True)
        tk.Label(txt, text=title, bg=BG, fg=FG, font=FONT_PAGE).pack(anchor="w")
        tk.Label(txt, text=subtitle, bg=BG, fg=MUTED, font=FONT_SM,
                 justify="left").pack(anchor="w", pady=(2, 0))

    def _make_terminal(self, parent, height=None):
        wrap = tk.Frame(parent, bg=TERM_BG, highlightbackground=BORDER_HL, highlightthickness=1)
        wrap.pack(fill="both", expand=True)

        # Barra de títol decorativa tipus finestra de terminal
        bar = tk.Frame(wrap, bg=PANEL)
        bar.pack(side="top", fill="x")
        dots = tk.Canvas(bar, width=62, height=26, bg=PANEL, bd=0, highlightthickness=0)
        for i, color in enumerate(("#ef4444", "#f59e0b", "#22c55e")):
            x = 14 + i * 16
            dots.create_oval(x - 5, 8, x + 5, 18, fill=color, outline="")
        dots.pack(side="left")
        tk.Label(bar, text="consola", bg=PANEL, fg=MUTED, font=FONT_SM).pack(side="left")
        tk.Frame(wrap, bg=BORDER_HL, height=1).pack(side="top", fill="x")

        kwargs = dict(bg=TERM_BG, fg=FG, font=MONO, relief="flat", wrap="word",
                      padx=14, pady=10, insertbackground=ACCENT, selectbackground=SELECT,
                      highlightthickness=0, borderwidth=0, spacing1=1, spacing3=2)
        if height is not None:
            kwargs["height"] = height
        txt = tk.Text(wrap, **kwargs)
        sb = ttk.Scrollbar(wrap, orient="vertical", command=txt.yview,
                           style="Term.Vertical.TScrollbar")
        txt.configure(yscrollcommand=sb.set)
        txt.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        return wrap, txt

    def _make_gradient_bar(self, parent, c1, c2, height=3):
        """Franja horitzontal amb degradat que s'adapta a l'amplada."""
        def rgb(h):
            return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

        cv = tk.Canvas(parent, height=height, bd=0, highlightthickness=0, bg=c1)
        a, b = rgb(c1), rgb(c2)

        def draw(_event=None):
            cv.delete("all")
            w = max(cv.winfo_width(), 2)
            steps = min(w, 256)
            for i in range(steps):
                t = i / (steps - 1)
                col = "#%02x%02x%02x" % tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3))
                cv.create_rectangle(int(i * w / steps), 0, int((i + 1) * w / steps) + 1,
                                    height, outline="", fill=col)

        cv.bind("<Configure>", draw)
        return cv

    # ------------------------------ Capçalera ------------------------------
    def _build_header(self):
        self._make_gradient_bar(self, ACCENT, ACCENT_2, 3).pack(fill="x")

        header = tk.Frame(self, bg=SIDEBAR, highlightbackground=BORDER, highlightthickness=1)
        header.pack(fill="x")
        inner = tk.Frame(header, bg=SIDEBAR)
        inner.pack(fill="x", padx=22, pady=14)

        logo = self._load_logo(48)
        if logo:
            self.logo_img = logo
            tk.Label(inner, image=self.logo_img, bg=SIDEBAR).pack(side="left", padx=(0, 14))
            try:
                self.iconphoto(True, self._load_logo(32) or self.logo_img)
            except tk.TclError:
                pass
        else:
            badge = tk.Label(inner, text="MFS", bg=ACCENT, fg="#06202e",
                             font=(FONT_T[0], 13, "bold"), width=5, height=2)
            badge.pack(side="left", padx=(0, 14))

        titles = tk.Frame(inner, bg=SIDEBAR)
        titles.pack(side="left")
        tk.Label(titles, text=COMPANY, bg=SIDEBAR, fg=FG, font=FONT_T).pack(anchor="w")
        tk.Label(titles, text="Security Audit Suite  ·  Recon · OSINT · Network · SSH · SMB",
                 bg=SIDEBAR, fg=ACCENT, font=FONT_SM).pack(anchor="w")

        # API Key Shodan a la dreta (targeta) amb botó mostrar/ocultar
        right = tk.Frame(inner, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        right.pack(side="right")
        chip = tk.Frame(right, bg=PANEL)
        chip.pack(padx=12, pady=8)
        tk.Label(chip, text="SHODAN API KEY", bg=PANEL, fg=MUTED, font=FONT_CAP).pack(anchor="w")
        key_row = tk.Frame(chip, bg=PANEL)
        key_row.pack(anchor="e", pady=(4, 0))
        self._api_visible = False
        self._api_entry = ttk.Entry(key_row, textvariable=self.api_key, show="•", width=30)
        self._api_entry.pack(side="left", padx=(0, 6))
        self._btn_eye = ttk.Button(key_row, text="👁", style="Secondary.TButton", width=3,
                                   command=self._toggle_api_visibility)
        self._btn_eye.pack(side="left")

    def _toggle_api_visibility(self):
        self._api_visible = not self._api_visible
        self._api_entry.configure(show="" if self._api_visible else "•")

    def _load_logo(self, size):
        if not LOGO_PATH.exists():
            return None
        try:
            if Image:
                img = Image.open(LOGO_PATH).convert("RGBA")
                img.thumbnail((size, size), Image.LANCZOS)
                return ImageTk.PhotoImage(img)
            img = tk.PhotoImage(file=str(LOGO_PATH))
            factor = max(1, max(img.width(), img.height()) // size)
            return img.subsample(factor, factor)
        except Exception:
            return None

    # ------------------------------ Navegació Lateral + Àrea Principal ------------------------------
    def _build_main_tabs(self):
        body = tk.Frame(self, bg=BG)
        body.pack(fill="both", expand=True)

        # Barra lateral
        sidebar = tk.Frame(body, bg=SIDEBAR, width=232,
                           highlightbackground=BORDER, highlightthickness=1)
        sidebar.pack(side="left", fill="y")
        sidebar.pack_propagate(False)

        tk.Label(sidebar, text="MÒDULS D'AUDITORIA", bg=SIDEBAR, fg=MUTED,
                 font=FONT_CAP).pack(anchor="w", padx=20, pady=(20, 10))

        # Contenidor de pàgines
        self.content_area = tk.Frame(body, bg=BG)
        self.content_area.pack(side="left", fill="both", expand=True, padx=22, pady=18)

        modules = [
            ("shodan", "🌐  Shodan Recon", "tab_shodan", self._build_shodan_subtabs),
            ("harvester", "🕵  The Harvester", "tab_harvester", self._build_harvester_tab),
            ("nmap", "📡  NMAP Scanner", "tab_nmap", self._build_nmap_tab),
            ("ssh", "🔐  SSH-Audit", "tab_ssh", self._build_ssh_audit_tab),
            ("enum", "🗂  Enum4linux", "tab_enum", self._build_enum4linux_tab),
        ]

        for key, label, attr_name, builder in modules:
            page = ttk.Frame(self.content_area)
            setattr(self, attr_name, page)
            self.pages[key] = page
            builder(page)

            btn_wrap = tk.Frame(sidebar, bg=SIDEBAR)
            btn_wrap.pack(fill="x", padx=10, pady=3)

            indicator = tk.Frame(btn_wrap, bg=SIDEBAR, width=4)
            indicator.pack(side="left", fill="y")

            btn = tk.Button(
                btn_wrap, text=label, anchor="w", font=FONT_B,
                bg=SIDEBAR, fg=MUTED, activebackground=PANEL_2, activeforeground=FG,
                relief="flat", bd=0, padx=14, pady=11, cursor="hand2",
                command=lambda k=key: self._select_page(k)
            )
            btn.pack(side="left", fill="x", expand=True)
            btn.bind("<Enter>", lambda e, k=key: self._nav_hover(k, True))
            btn.bind("<Leave>", lambda e, k=key: self._nav_hover(k, False))
            self.nav_buttons[key] = (btn, indicator)

        # Peu de la barra lateral
        tk.Frame(sidebar, bg=BORDER, height=1).pack(side="bottom", fill="x", padx=14, pady=(0, 10))
        tk.Label(sidebar, text="SQLite · JSON Reports\nAsync Subprocess Engine",
                 bg=SIDEBAR, fg=MUTED, font=FONT_SM, justify="left").pack(
            side="bottom", anchor="w", padx=18, pady=(0, 14))

        self._select_page("shodan")

    def _nav_hover(self, key, inside):
        if key == getattr(self, "_current_page", None):
            return
        btn, _ = self.nav_buttons[key]
        btn.configure(bg=PANEL if inside else SIDEBAR, fg=FG if inside else MUTED)

    def _select_page(self, key):
        self._current_page = key
        for k, page in self.pages.items():
            btn, ind = self.nav_buttons[k]
            if k == key:
                page.pack(fill="both", expand=True)
                btn.configure(bg=PANEL_2, fg=ACCENT)
                ind.configure(bg=ACCENT)
            else:
                page.pack_forget()
                btn.configure(bg=SIDEBAR, fg=MUTED)
                ind.configure(bg=SIDEBAR)

    # ------------------------------ Mòdul Shodan ------------------------------
    def _build_shodan_subtabs(self, parent):
        self._make_page_header(
            parent,
            "Shodan Recon",
            "Consulta d'adreces IP públiques, serveis exposats, banners i vulnerabilitats."
        )

        self.shodan_nb = ttk.Notebook(parent)
        self.shodan_nb.pack(fill="both", expand=True)

        self.tab_host = ttk.Frame(self.shodan_nb)
        self.tab_search = ttk.Frame(self.shodan_nb)
        self.shodan_nb.add(self.tab_host, text="  Consulta d'Host  ")
        self.shodan_nb.add(self.tab_search, text="  Cerca de serveis  ")

        self._build_host_tab()
        self._build_search_tab()

    def _build_host_tab(self):
        f = self.tab_host
        _, bar = self._make_card(f, pady=(10, 10))
        ttk.Label(bar, text="Adreça IP pública:", style="Card.TLabel").pack(side="left", padx=(0, 10))
        self.ip_entry = ttk.Entry(bar, width=30)
        self.ip_entry.pack(side="left", padx=(0, 10))
        self.ip_entry.bind("<Return>", lambda e: self.lookup_host())
        self.btn_host = ttk.Button(bar, text="Consultar", style="Accent.TButton",
                                   command=self.lookup_host)
        self.btn_host.pack(side="left")

        _, inner = self._make_card(f, pady=(0, 10))
        inner.columnconfigure(1, weight=1)

        self.lbl_ip = self._kv(inner, 0, "Adreça IP")
        self.lbl_hosts = self._kv(inner, 1, "Hostnames")
        self.lbl_ports = self._kv(inner, 2, "Ports oberts")
        self.lbl_sw = self._kv(inner, 3, "Software (CPE)")
        self.lbl_vulns = self._kv(inner, 4, "Vulnerabilitats")
        self.lbl_src = self._kv(inner, 5, "Font de dades")

        tree_wrap = tk.Frame(f, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        tree_wrap.pack(fill="both", expand=True, pady=(0, 8))

        cols = ("port", "proto", "service", "version")
        self.tree_host = ttk.Treeview(tree_wrap, columns=cols, show="headings", height=6)
        for c, t, w in (("port", "Port", 80), ("proto", "Protocol", 90),
                        ("service", "Servei / Producte", 340),
                        ("version", "Versió", 160)):
            self.tree_host.heading(c, text=t)
            self.tree_host.column(c, width=w, anchor="w")
        sb = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_host.yview)
        self.tree_host.configure(yscrollcommand=sb.set)
        self.tree_host.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        self.tree_host.bind("<<TreeviewSelect>>", self._show_banner)

        ttk.Label(f, text="Banner del port seleccionat", style="Sub.TLabel").pack(
            anchor="w", pady=(2, 4))
        b_wrap = tk.Frame(f, bg=TERM_BG, highlightbackground=BORDER_HL, highlightthickness=1)
        b_wrap.pack(fill="x")
        self.banner_txt = tk.Text(b_wrap, height=4, bg=TERM_BG, fg=FG, font=MONO,
                                  relief="flat", wrap="word", padx=10, pady=8,
                                  insertbackground=ACCENT, state="disabled",
                                  highlightthickness=0, spacing1=1, spacing3=2,
                                  selectbackground=SELECT)
        self.banner_txt.pack(fill="x")

    def _kv(self, parent, row, key):
        ttk.Label(parent, text=key, style="Muted.TLabel", width=18).grid(
            row=row, column=0, sticky="nw", pady=3)
        v = ttk.Label(parent, text="—", style="Value.TLabel", wraplength=700,
                      justify="left")
        v.grid(row=row, column=1, sticky="w", pady=3)
        return v

    def _build_search_tab(self):
        f = self.tab_search
        _, bar = self._make_card(f, pady=(10, 10))
        ttk.Label(bar, text="Servei / producte:", style="Card.TLabel").pack(side="left", padx=(0, 10))
        self.q_entry = ttk.Entry(bar, width=30)
        self.q_entry.pack(side="left", padx=(0, 10))
        self.q_entry.insert(0, "proftpd")
        self.q_entry.bind("<Return>", lambda e: self.search_service())

        ttk.Label(bar, text="Resultats:", style="Card.TLabel").pack(side="left", padx=(10, 6))
        self.limit = tk.StringVar(value="10")
        ttk.Combobox(bar, textvariable=self.limit, values=("5", "10"),
                     width=5, state="readonly").pack(side="left", padx=(0, 10))

        self.btn_search = ttk.Button(bar, text="Cercar", style="Accent.TButton",
                                     command=self.search_service)
        self.btn_search.pack(side="left")

        ttk.Label(bar, text="Exemples: proftpd · nginx · webcam · apache",
                  style="Muted.TLabel").pack(side="right")

        tree_wrap = tk.Frame(f, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        tree_wrap.pack(fill="both", expand=True, pady=(0, 8))

        cols = ("ip", "port", "org")
        self.tree_search = ttk.Treeview(tree_wrap, columns=cols, show="headings")
        for c, t, w in (("ip", "Adreça IP", 190), ("port", "Port", 90),
                        ("org", "Organització / ISP", 520)):
            self.tree_search.heading(c, text=t)
            self.tree_search.column(c, width=w, anchor="w")
        sb = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_search.yview)
        self.tree_search.configure(yscrollcommand=sb.set)
        self.tree_search.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        self.lbl_total = ttk.Label(f, text="", style="Sub.TLabel")
        self.lbl_total.pack(anchor="w")

        self.tree_search.bind("<Double-1>", self._send_ip_to_host)

    # ------------------------------ Mòdul The Harvester ------------------------------
    def _build_harvester_tab(self, f):
        self._make_page_header(
            f,
            "Cerca OSINT amb The Harvester",
            "Recopilació de subdominis, correus electrònics i hosts públics en temps real."
        )

        card, inner = self._make_card(f, pady=(0, 12))

        ttk.Label(inner, text="Domini Objectiu (-d):", style="Card.TLabel").grid(row=0, column=0, sticky="w", pady=5)
        self.harvest_domain = ttk.Entry(inner, width=30)
        self.harvest_domain.insert(0, "iesebre.com")
        self.harvest_domain.grid(row=0, column=1, sticky="w", padx=10, pady=5)

        ttk.Label(inner, text="Font de dades (-b):", style="Card.TLabel").grid(row=0, column=2, sticky="w", pady=5, padx=(20, 0))
        self.harvest_source = tk.StringVar(value="duckduckgo")
        cb_source = ttk.Combobox(
            inner,
            textvariable=self.harvest_source,
            values=("duckduckgo", "bing", "crtsh", "google", "linkedin", "all"),
            width=16,
            state="readonly"
        )
        cb_source.grid(row=0, column=3, sticky="w", padx=10, pady=5)

        self.save_file_var = tk.BooleanVar(value=False)
        chk_save = ttk.Checkbutton(inner, text="Guardar resultats en fitxer (-f)", variable=self.save_file_var,
                                   style="Card.TCheckbutton", command=self._toggle_file_entry)
        chk_save.grid(row=1, column=0, columnspan=2, sticky="w", pady=6)

        self.lbl_filename = ttk.Label(inner, text="Nom fitxer:", style="Card.TLabel")
        self.lbl_filename.grid(row=1, column=2, sticky="w", pady=6, padx=(20, 0))
        self.harvest_filename = ttk.Entry(inner, width=22, state="disabled")
        self.harvest_filename.insert(0, "resultats_osint")
        self.harvest_filename.grid(row=1, column=3, sticky="w", padx=10, pady=6)

        btn_row = tk.Frame(card, bg=PANEL)
        btn_row.pack(fill="x", padx=16, pady=(0, 12))
        self.btn_harvest = ttk.Button(btn_row, text="▶  Executar The Harvester", style="Accent.TButton",
                                      command=self.run_harvester)
        self.btn_harvest.pack(side="right")

        ttk.Label(f, text="Sortida de la consola (Subprocess)", style="Sub.TLabel").pack(anchor="w", pady=(0, 4))
        _, self.harvest_output = self._make_terminal(f)

    def _toggle_file_entry(self):
        if self.save_file_var.get():
            self.harvest_filename.configure(state="normal")
        else:
            self.harvest_filename.configure(state="disabled")

    def run_harvester(self):
        domini = self.harvest_domain.get().strip()
        font = self.harvest_source.get()

        if not domini:
            messagebox.showwarning("Atenció", "Introdueix un domini vàlid.")
            return

        venv_bin = Path(sys.executable).parent / "theHarvester"
        exe = str(venv_bin) if venv_bin.exists() else "theHarvester"

        cmd_list = [exe, "-d", domini, "-b", font, "-l", "500"]

        if self.save_file_var.get():
            fname = self.harvest_filename.get().strip()
            if not fname:
                messagebox.showwarning("Atenció", "Introdueix un nom per al fitxer de resultats.")
                return
            cmd_list.extend(["-f", fname])

        self.harvest_output.delete("1.0", "end")
        self.harvest_output.insert("1.0", f"[*] Executant: {' '.join(cmd_list)}\n[*] Espereu si us plau (pot trigar 15-40 segons)...\n\n")
        self.set_status(f"Executant The Harvester sobre {domini} ({font})...", ACCENT)
        self.btn_harvest.state(["disabled"])

        def worker():
            env = os.environ.copy()
            env["PYTHONUNBUFFERED"] = "1"
            env["PATH"] = f"{Path(sys.executable).parent}:{env.get('PATH', '')}"

            try:
                proc = subprocess.Popen(
                    cmd_list,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1,
                    env=env
                )
                for line in iter(proc.stdout.readline, ""):
                    if line:
                        self.after(0, self._append_harvest_output, line)
                proc.stdout.close()
                rc = proc.wait()

                if rc == 0:
                    self.after(0, lambda: self.set_status("✔ Execució de The Harvester finalitzada.", OK))
                else:
                    self.after(0, lambda: self.set_status(f"Finalitzat amb codi {rc}.", ERR))
            except FileNotFoundError:
                err_msg = (
                    f"\n[!] ERROR: No s'ha trobat '{exe}'.\n"
                    "Instal·la'l executant a la terminal del teu venv:\n"
                    "  pip install git+https://github.com/laramies/theHarvester.git\n"
                )
                self.after(0, lambda: self._append_harvest_output(err_msg))
                self.after(0, lambda: self.set_status("Error: theHarvester no trobat.", ERR))
            except Exception as e:
                self.after(0, lambda e=e: self._append_harvest_output(f"\n[Error]: {str(e)}\n"))
                self.after(0, lambda: self.set_status("Error en l'execució.", ERR))
            finally:
                self.after(0, lambda: self.btn_harvest.state(["!disabled"]))

        threading.Thread(target=worker, daemon=True).start()

    def _append_harvest_output(self, text):
        self.harvest_output.insert("end", text)
        self.harvest_output.see("end")

    # ------------------------------ Mòdul NMAP ------------------------------
    def _build_nmap_tab(self, f):
        self._make_page_header(
            f,
            "NMAP Network Scanner",
            "Descobriment d'hosts actius, ports oberts, detecció de versions i scripts NSE de vulnerabilitats."
        )

        card, inner = self._make_card(f, pady=(0, 12))

        ttk.Label(inner, text="Objectiu (IP / Rang / Xarxa):", style="Card.TLabel").grid(
            row=0, column=0, sticky="w", pady=5)
        self.nmap_target = ttk.Entry(inner, width=28)
        self.nmap_target.insert(0, "127.0.0.1")
        self.nmap_target.grid(row=0, column=1, sticky="w", padx=10, pady=5)
        self.nmap_target.bind("<Return>", lambda e: self.run_nmap_scan())

        ttk.Label(inner, text="Modalitat d'escaneig:", style="Card.TLabel").grid(
            row=0, column=2, sticky="w", pady=5, padx=(18, 0))
        self.nmap_mode = tk.StringVar(value="1. Descobriment d'hosts actius (-sn)")
        self.cb_nmap_mode = ttk.Combobox(
            inner,
            textvariable=self.nmap_mode,
            values=(
                "1. Descobriment d'hosts actius (-sn)",
                "2. Escaneig de ports oberts (--open)",
                "3. Serveis i versions (-sV)",
                "4. Vulnerabilitats (--script vuln)"
            ),
            width=34,
            state="readonly"
        )
        self.cb_nmap_mode.grid(row=0, column=3, sticky="w", padx=10, pady=5)
        self.cb_nmap_mode.bind("<<ComboboxSelected>>", self._on_nmap_mode_change)

        ttk.Label(inner, text="Abast de ports:", style="Card.TLabel").grid(
            row=1, column=0, sticky="w", pady=5)
        self.nmap_port_scope = tk.StringVar(value="Ports per defecte (Top 1000)")
        self.cb_nmap_ports = ttk.Combobox(
            inner,
            textvariable=self.nmap_port_scope,
            values=(
                "Ports per defecte (Top 1000)",
                "Port concret o rang (-p)",
                "Tots els ports (-p-)"
            ),
            width=26,
            state="readonly"
        )
        self.cb_nmap_ports.grid(row=1, column=1, sticky="w", padx=10, pady=5)
        self.cb_nmap_ports.bind("<<ComboboxSelected>>", self._on_nmap_mode_change)

        ttk.Label(inner, text="Port / Rang (ex. 80,443 o 1-1000):", style="Card.TLabel").grid(
            row=1, column=2, sticky="w", pady=5, padx=(18, 0))
        self.nmap_ports_entry = ttk.Entry(inner, width=26)
        self.nmap_ports_entry.insert(0, "22,80,443")
        self.nmap_ports_entry.grid(row=1, column=3, sticky="w", padx=10, pady=5)

        btn_bar = tk.Frame(card, bg=PANEL)
        btn_bar.pack(fill="x", padx=16, pady=(2, 12))
        ttk.Label(
            btn_bar,
            text="Exemples: 192.168.1.0/24 · 192.168.1.1-50 · scanme.nmap.org",
            style="Muted.TLabel"
        ).pack(side="left")

        self.btn_nmap_stop = ttk.Button(
            btn_bar, text="■  Aturar", style="Danger.TButton", command=self.stop_nmap_scan
        )
        self.btn_nmap_stop.state(["disabled"])
        self.btn_nmap_stop.pack(side="right", padx=(8, 0))

        self.btn_nmap = ttk.Button(
            btn_bar, text="▶  Executar Nmap", style="Accent.TButton", command=self.run_nmap_scan
        )
        self.btn_nmap.pack(side="right")

        ttk.Label(f, text="Sortida de Nmap", style="Sub.TLabel").pack(anchor="w", pady=(0, 4))
        _, self.nmap_output = self._make_terminal(f)

        self._on_nmap_mode_change()

    def _on_nmap_mode_change(self, _event=None):
        mode = self.nmap_mode.get()
        if mode.startswith("1."):
            self.cb_nmap_ports.configure(state="disabled")
            self.nmap_ports_entry.configure(state="disabled")
        else:
            self.cb_nmap_ports.configure(state="readonly")
            if self.nmap_port_scope.get() == "Port concret o rang (-p)":
                self.nmap_ports_entry.configure(state="normal")
            else:
                self.nmap_ports_entry.configure(state="disabled")

    def run_nmap_scan(self):
        target = self.nmap_target.get().strip()
        if not target:
            messagebox.showwarning("Atenció", "Introdueix una IP, rang o domini objectiu.")
            return

        mode = self.nmap_mode.get()
        scope = self.nmap_port_scope.get()
        cmd_list = ["nmap"]

        if mode.startswith("1."):
            cmd_list.append("-sn")
        elif mode.startswith("2."):
            cmd_list.append("--open")
        elif mode.startswith("3."):
            cmd_list.append("-sV")
        elif mode.startswith("4."):
            cmd_list.extend(["-sV", "--script", "vuln"])

        if not mode.startswith("1."):
            if scope == "Port concret o rang (-p)":
                ports = self.nmap_ports_entry.get().strip()
                if not ports:
                    messagebox.showwarning("Atenció", "Introdueix un port o rang de ports (ex. 80 o 1-1000).")
                    return
                cmd_list.extend(["-p", ports])
            elif scope == "Tots els ports (-p-)":
                cmd_list.append("-p-")

        cmd_list.append(target)

        self.nmap_output.delete("1.0", "end")
        self.nmap_output.insert("1.0", f"[*] Executant: {' '.join(cmd_list)}\n[*] Escanejant, espereu si us plau...\n\n")
        self.set_status(f"Executant Nmap sobre {target}...", ACCENT)
        self.btn_nmap.state(["disabled"])
        self.btn_nmap_stop.state(["!disabled"])

        def worker():
            try:
                self.nmap_proc = subprocess.Popen(
                    cmd_list,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    bufsize=1
                )
                for line in iter(self.nmap_proc.stdout.readline, ""):
                    if line:
                        self.after(0, self._append_nmap_output, line)
                self.nmap_proc.stdout.close()
                rc = self.nmap_proc.wait()

                if rc == 0:
                    self.after(0, lambda: self.set_status("✔ Escaneig Nmap finalitzat correctament.", OK))
                elif rc in (-15, 15, 1):
                    self.after(0, lambda: self.set_status("Escaneig Nmap aturat o finalitzat amb avisos.", MUTED))
                else:
                    self.after(0, lambda: self.set_status(f"Nmap finalitzat amb codi {rc}.", ERR))
            except FileNotFoundError:
                err_msg = (
                    "\n[!] ERROR: No s'ha trobat l'executable 'nmap' al sistema.\n"
                    "Instal·la Nmap (p. ex. 'sudo apt install nmap' a Linux o des de nmap.org a Windows) "
                    "i assegura't que estigui al PATH.\n"
                )
                self.after(0, lambda: self._append_nmap_output(err_msg))
                self.after(0, lambda: self.set_status("Error: Nmap no instal·lat.", ERR))
            except Exception as e:
                self.after(0, lambda e=e: self._append_nmap_output(f"\n[Error]: {str(e)}\n"))
                self.after(0, lambda: self.set_status("Error en l'execució de Nmap.", ERR))
            finally:
                self.nmap_proc = None
                self.after(0, lambda: self.btn_nmap.state(["!disabled"]))
                self.after(0, lambda: self.btn_nmap_stop.state(["disabled"]))

        threading.Thread(target=worker, daemon=True).start()

    def stop_nmap_scan(self):
        if self.nmap_proc and self.nmap_proc.poll() is None:
            self.nmap_proc.terminate()
            self._append_nmap_output("\n[!] Escaneig aturat per l'usuari.\n")
            self.set_status("Escaneig Nmap aturat.", ERR)

    def _append_nmap_output(self, text):
        self.nmap_output.insert("end", text)
        self.nmap_output.see("end")

    # ------------------------------ Mòdul SSH-Audit ------------------------------
    def _build_ssh_audit_tab(self, f):
        self._make_page_header(
            f,
            "SSH-Audit",
            "Anàlisi criptogràfica de servidors SSH, detecció d'algorismes obsolets, CVEs i recomanacions."
        )

        _, inner = self._make_card(f, pady=(0, 10))

        ttk.Label(inner, text="Servidor SSH (IP o Hostname):", style="Card.TLabel").pack(side="left", padx=(0, 8))
        self.ssh_target = ttk.Entry(inner, width=26)
        self.ssh_target.insert(0, "127.0.0.1")
        self.ssh_target.pack(side="left", padx=(0, 12))
        self.ssh_target.bind("<Return>", lambda e: self.run_ssh_audit())

        ttk.Label(inner, text="Port:", style="Card.TLabel").pack(side="left", padx=(0, 6))
        self.ssh_port = ttk.Entry(inner, width=7)
        self.ssh_port.insert(0, "22")
        self.ssh_port.pack(side="left", padx=(0, 12))

        self.btn_ssh = ttk.Button(inner, text="▶  Auditar SSH", style="Accent.TButton",
                                  command=self.run_ssh_audit)
        self.btn_ssh.pack(side="left", padx=(0, 8))

        self.btn_ssh_export = ttk.Button(inner, text="Exportar JSON", style="Secondary.TButton",
                                         command=self.export_ssh_report)
        self.btn_ssh_export.state(["disabled"])
        self.btn_ssh_export.pack(side="right", padx=(6, 0))

        self.btn_ssh_hist = ttk.Button(inner, text="Historial (BD)", style="Secondary.TButton",
                                       command=self.show_ssh_history)
        self.btn_ssh_hist.pack(side="right")

        _, s_inner = self._make_card(f, pady=(0, 10))
        s_inner.columnconfigure(1, weight=1)

        self.lbl_ssh_target = self._kv(s_inner, 0, "Servidor objectiu")
        self.lbl_ssh_banner = self._kv(s_inner, 1, "Banner SSH")
        self.lbl_ssh_stats = self._kv(s_inner, 2, "Resum auditoria")

        ttk.Label(f, text="Resultats jeràrquics (Claus d'host, Xifrat, KEX, MACs, CVEs i Recomanacions)",
                  style="Sub.TLabel").pack(anchor="w", pady=(0, 4))

        tree_frame = tk.Frame(f, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        tree_frame.pack(fill="both", expand=True)

        cols = ("status", "details")
        self.tree_ssh = ttk.Treeview(tree_frame, columns=cols, show="tree headings")
        self.tree_ssh.heading("#0", text="Categoria / Algorisme")
        self.tree_ssh.heading("status", text="Estat")
        self.tree_ssh.heading("details", text="Observacions / Detalls")

        self.tree_ssh.column("#0", width=310, anchor="w")
        self.tree_ssh.column("status", width=100, anchor="center")
        self.tree_ssh.column("details", width=480, anchor="w")

        self.tree_ssh.tag_configure("cat", foreground=ACCENT, background=PANEL_3, font=FONT_B)
        self.tree_ssh.tag_configure("ok", foreground=OK)
        self.tree_ssh.tag_configure("warn", foreground=WARN)
        self.tree_ssh.tag_configure("fail", foreground=ERR)

        sb = ttk.Scrollbar(tree_frame, orient="vertical", command=self.tree_ssh.yview)
        self.tree_ssh.configure(yscrollcommand=sb.set)
        self.tree_ssh.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

    def run_ssh_audit(self):
        target = self.ssh_target.get().strip()
        port_str = self.ssh_port.get().strip() or "22"

        if not target:
            messagebox.showwarning("Atenció", "Introdueix una adreça IP o un hostname.")
            return
        try:
            port = int(port_str)
            if not (1 <= port <= 65535):
                raise ValueError
        except ValueError:
            messagebox.showerror("Port invàlid", "Introdueix un número de port vàlid (1-65535).")
            return

        venv_bin = Path(sys.executable).parent / "ssh-audit"
        exe = str(venv_bin) if venv_bin.exists() else "ssh-audit"
        cmd = [exe, "-j", "-p", str(port), target]

        self.set_status(f"Auditant servidor SSH {target}:{port}...", ACCENT)
        self.btn_ssh.state(["disabled"])

        def worker():
            try:
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
                stdout = proc.stdout.strip()
                stderr = proc.stderr.strip()

                if not stdout:
                    raise RuntimeError(stderr or f"No s'ha pogut connectar a {target}:{port} (codi {proc.returncode}).")

                data = json.loads(stdout)
                self.after(0, lambda: self._ssh_audit_ok(target, port, data, save_db=True))
            except FileNotFoundError:
                self.after(0, lambda: self._ssh_audit_err(
                    "No s'ha trobat 'ssh-audit'. Instal·la'l executant: pip install ssh-audit"
                ))
            except json.JSONDecodeError:
                self.after(0, lambda: self._ssh_audit_err(
                    f"La sortida de ssh-audit no és JSON vàlid.\nDetall: {(stdout or stderr)[:300]}"
                ))
            except subprocess.TimeoutExpired:
                self.after(0, lambda: self._ssh_audit_err("Temps d'espera esgotat connectant al servidor SSH."))
            except Exception as e:
                self.after(0, lambda e=e: self._ssh_audit_err(str(e)))
            finally:
                self.after(0, lambda: self.btn_ssh.state(["!disabled"]))

        threading.Thread(target=worker, daemon=True).start()

    @staticmethod
    def _classify_ssh_item(item):
        if isinstance(item, str):
            return item, "OK", "ok", "Suportat"

        name = item.get("algorithm", "Desconegut")
        if item.get("keysize"):
            name = f"{name} ({item['keysize']} bits)"

        notes = item.get("notes") or {}
        fails = notes.get("fail") or []
        warns = notes.get("warn") or []
        infos = notes.get("info") or []

        if fails:
            return name, "FAIL", "fail", " · ".join(fails)
        if warns:
            return name, "WARN", "warn", " · ".join(warns)
        return name, "OK", "ok", (" · ".join(infos) if infos else "Configuració correcta")

    def _ssh_audit_ok(self, target, port, data, save_db=True):
        self.last_ssh_report = {"target": target, "port": port, "audit": data}
        self.btn_ssh_export.state(["!disabled"])

        banner_info = data.get("banner") or {}
        banner_raw = banner_info.get("raw") if isinstance(banner_info, dict) else str(banner_info)
        banner_raw = banner_raw or "No detectat"

        self.tree_ssh.delete(*self.tree_ssh.get_children())
        fails = warns = oks = 0

        sections = [
            ("key", "Claus d'Host (Host Keys)"),
            ("enc", "Algorismes de Xifrat (Ciphers)"),
            ("kex", "Intercanvi de Claus (KEX)"),
            ("mac", "Codis d'Autenticació de Missatges (MACs)"),
        ]

        for key_name, title in sections:
            items = data.get(key_name) or []
            cat_id = self.tree_ssh.insert("", "end", text=f"{title} ({len(items)})",
                                          values=("", ""), tags=("cat",), open=True)
            for item in items:
                name, st, tag, detail = self._classify_ssh_item(item)
                if tag == "fail":
                    fails += 1
                elif tag == "warn":
                    warns += 1
                else:
                    oks += 1
                self.tree_ssh.insert(cat_id, "end", text=name, values=(st, detail), tags=(tag,))

        cves = data.get("cves") or []
        cve_cat = self.tree_ssh.insert("", "end", text=f"Vulnerabilitats (CVEs) ({len(cves)})",
                                       values=("", ""), tags=("cat",), open=bool(cves))
        for cve in cves:
            cname = cve.get("name", "CVE")
            cvss = cve.get("cvssv2", "?")
            desc = cve.get("description", "")
            fails += 1
            self.tree_ssh.insert(cve_cat, "end", text=f"{cname} (CVSS {cvss})",
                                 values=("FAIL", desc), tags=("fail",))

        recs = data.get("recommendations") or {}
        rec_cat = self.tree_ssh.insert("", "end", text="Recomanacions d'enduriment",
                                       values=("", ""), tags=("cat",), open=True)
        rec_count = 0
        for sev, tag, label in (("critical", "fail", "CRÍTIC"), ("warning", "warn", "AVÍS")):
            actions = recs.get(sev) or {}
            for action, groups in actions.items():
                if not isinstance(groups, dict):
                    continue
                for grp, algs in groups.items():
                    alg_names = [a.get("name", str(a)) if isinstance(a, dict) else str(a) for a in algs]
                    if alg_names:
                        rec_count += 1
                        self.tree_ssh.insert(
                            rec_cat, "end",
                            text=f"[{action.upper()}] {grp}",
                            values=(label, ", ".join(alg_names)),
                            tags=(tag,)
                        )
        if rec_count == 0:
            self.tree_ssh.insert(rec_cat, "end", text="Cap canvi recomanat",
                                 values=("OK", "El servidor compleix les bones pràctiques."), tags=("ok",))

        self.lbl_ssh_target.configure(text=f"{target}:{port}")
        self.lbl_ssh_banner.configure(text=banner_raw)
        self.lbl_ssh_stats.configure(
            text=f"FAIL: {fails}   ·   WARN: {warns}   ·   OK: {oks}   ·   CVEs: {len(cves)}"
        )

        if save_db:
            self._save_ssh_audit_db(target, port, banner_raw, fails, warns, oks, data)
            self.set_status(f"✔ Auditoria SSH completada i desada a {DB_PATH.name}.", OK)
        else:
            self.set_status(f"✔ Informe històric carregat ({target}:{port}).", ACCENT)

    def _ssh_audit_err(self, msg):
        self.set_status("Error en l'auditoria SSH.", ERR)
        messagebox.showerror("Error SSH-Audit", msg)

    def export_ssh_report(self):
        if not self.last_ssh_report:
            return
        target = self.last_ssh_report["target"].replace(":", "_")
        path = filedialog.asksaveasfilename(
            defaultextension=".json",
            initialfile=f"ssh_audit_{target}.json",
            filetypes=[("Fitxer JSON", "*.json")]
        )
        if not path:
            return
        with open(path, "w", encoding="utf-8") as fp:
            json.dump(self.last_ssh_report, fp, indent=2, ensure_ascii=False)
        self.set_status(f"✔ Informe exportat a {Path(path).name}.", OK)

    def show_ssh_history(self):
        win = tk.Toplevel(self)
        win.title("Historial d'Auditories SSH (SQLite)")
        win.geometry("780x440")
        win.configure(bg=BG)

        tk.Label(win, text="Historial d'Auditories SSH", bg=BG, fg=FG,
                 font=FONT_H2).pack(anchor="w", padx=16, pady=(14, 2))
        tk.Label(win, text="Fes doble clic sobre un registre per carregar-lo a la vista principal.",
                 bg=BG, fg=MUTED, font=FONT_SM).pack(anchor="w", padx=16, pady=(0, 10))

        wrap = tk.Frame(win, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        wrap.pack(fill="both", expand=True, padx=16, pady=(0, 16))

        cols = ("id", "ts", "target", "banner", "resum")
        tree = ttk.Treeview(wrap, columns=cols, show="headings")
        for c, t, w in (("id", "ID", 45), ("ts", "Data i hora", 145),
                        ("target", "Servidor", 140), ("banner", "Banner", 240),
                        ("resum", "FAIL / WARN / OK", 150)):
            tree.heading(c, text=t)
            tree.column(c, width=w, anchor="w")
        sb = ttk.Scrollbar(wrap, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=sb.set)
        tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute(
                "SELECT id, timestamp, target, port, banner, fail_count, warn_count, ok_count "
                "FROM ssh_audits ORDER BY id DESC LIMIT 50"
            ).fetchall()

        for r in rows:
            tree.insert("", "end", values=(
                r[0], r[1], f"{r[2]}:{r[3]}", r[4] or "—", f"{r[5]} / {r[6]} / {r[7]}"
            ))

        def load_selected(_event=None):
            sel = tree.selection()
            if not sel:
                return
            audit_id = tree.item(sel[0], "values")[0]
            with sqlite3.connect(DB_PATH) as conn:
                row = conn.execute(
                    "SELECT target, port, raw_json FROM ssh_audits WHERE id = ?", (audit_id,)
                ).fetchone()
            if row:
                self._ssh_audit_ok(row[0], row[1], json.loads(row[2]), save_db=False)
                win.destroy()

        tree.bind("<Double-1>", load_selected)

    # ------------------------------ Mòdul Enum4linux ------------------------------
    def _build_enum4linux_tab(self, f):
        self._make_page_header(
            f,
            "Enum4linux (SMB / NetBIOS)",
            "Enumeració d'usuaris, grups, comparticions, sessions nul·les i polítiques en sistemes Windows/Samba."
        )

        _, inner = self._make_card(f, pady=(0, 10))

        top_row = tk.Frame(inner, bg=PANEL)
        top_row.pack(fill="x", pady=(0, 8))

        ttk.Label(top_row, text="Objectiu (IP o Rang CIDR):", style="Card.TLabel").pack(side="left", padx=(0, 8))
        self.enum_target = ttk.Entry(top_row, width=26)
        self.enum_target.insert(0, "192.168.1.10")
        self.enum_target.pack(side="left", padx=(0, 10))
        self.enum_target.bind("<Return>", lambda e: self.run_enum4linux())

        self.btn_enum = ttk.Button(top_row, text="▶  Executar Enum4linux", style="Accent.TButton",
                                   command=self.run_enum4linux)
        self.btn_enum.pack(side="left", padx=(0, 6))

        self.btn_enum_stop = ttk.Button(top_row, text="■  Aturar", style="Danger.TButton",
                                        command=self.stop_enum4linux)
        self.btn_enum_stop.state(["disabled"])
        self.btn_enum_stop.pack(side="left", padx=(0, 10))

        self.btn_enum_export = ttk.Button(top_row, text="Exportar JSON", style="Secondary.TButton",
                                          command=self.export_enum_report)
        self.btn_enum_export.state(["disabled"])
        self.btn_enum_export.pack(side="right", padx=(6, 0))

        self.btn_enum_hist = ttk.Button(top_row, text="Historial (BD)", style="Secondary.TButton",
                                        command=self.show_enum_history)
        self.btn_enum_hist.pack(side="right")

        opt_row = tk.Frame(inner, bg=PANEL)
        opt_row.pack(fill="x")

        self.enum_opt_all = tk.BooleanVar(value=True)
        self.enum_opt_users = tk.BooleanVar(value=True)
        self.enum_opt_groups = tk.BooleanVar(value=True)
        self.enum_opt_shares = tk.BooleanVar(value=True)
        self.enum_opt_os = tk.BooleanVar(value=True)
        self.enum_opt_rid = tk.BooleanVar(value=False)

        chk_cfg = dict(style="Card.TCheckbutton")
        ttk.Checkbutton(opt_row, text="Complet (-a)", variable=self.enum_opt_all,
                       command=self._toggle_enum_opts, **chk_cfg).pack(side="left", padx=(0, 12))

        self.enum_sub_chks = []
        for label, var in (
            ("Usuaris (-U)", self.enum_opt_users),
            ("Grups (-G)", self.enum_opt_groups),
            ("Shares (-S)", self.enum_opt_shares),
            ("Domini / SO (-o -P)", self.enum_opt_os),
            ("RID Cycling (-r)", self.enum_opt_rid),
        ):
            c = ttk.Checkbutton(opt_row, text=label, variable=var, **chk_cfg)
            c.pack(side="left", padx=(0, 10))
            self.enum_sub_chks.append(c)

        self._toggle_enum_opts()

        _, s_inner = self._make_card(f, pady=(0, 10))
        s_inner.columnconfigure(1, weight=1)

        self.lbl_enum_target = self._kv(s_inner, 0, "Objectiu / Domini")
        self.lbl_enum_stats = self._kv(s_inner, 1, "Resum enumeració")

        enum_nb = ttk.Notebook(f)
        enum_nb.pack(fill="both", expand=True)

        tab_struct = ttk.Frame(enum_nb)
        tab_raw = ttk.Frame(enum_nb)
        enum_nb.add(tab_struct, text="  Resultats Estructurats  ")
        enum_nb.add(tab_raw, text="  Sortida Completa (Raw)  ")

        tree_wrap = tk.Frame(tab_struct, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        tree_wrap.pack(fill="both", expand=True, pady=(6, 0))

        cols = ("severity", "details")
        self.tree_enum = ttk.Treeview(tree_wrap, columns=cols, show="tree headings")
        self.tree_enum.heading("#0", text="Host / Categoria / Element")
        self.tree_enum.heading("severity", text="Nivell")
        self.tree_enum.heading("details", text="Detalls / Informació")

        self.tree_enum.column("#0", width=310, anchor="w")
        self.tree_enum.column("severity", width=110, anchor="center")
        self.tree_enum.column("details", width=480, anchor="w")

        self.tree_enum.tag_configure("cat", foreground=ACCENT, background=PANEL_3, font=FONT_B)
        self.tree_enum.tag_configure("ok", foreground=OK)
        self.tree_enum.tag_configure("warn", foreground=WARN)
        self.tree_enum.tag_configure("fail", foreground=ERR)

        sb_tree = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_enum.yview)
        self.tree_enum.configure(yscrollcommand=sb_tree.set)
        self.tree_enum.pack(side="left", fill="both", expand=True)
        sb_tree.pack(side="right", fill="y")

        raw_pad = tk.Frame(tab_raw, bg=BG)
        raw_pad.pack(fill="both", expand=True, pady=(6, 0))
        _, self.enum_raw = self._make_terminal(raw_pad)

    def _toggle_enum_opts(self):
        st = "disabled" if self.enum_opt_all.get() else "normal"
        for c in self.enum_sub_chks:
            c.configure(state=st)

    def _expand_enum_targets(self, raw_target):
        if "/" in raw_target:
            net = ipaddress.ip_network(raw_target, strict=False)
            hosts = [str(ip) for ip in net.hosts()]
            if len(hosts) > 32:
                if not messagebox.askyesno(
                    "Rang gran",
                    f"El rang conté {len(hosts)} hosts. Vols limitar l'enumeració als primers 16 hosts?"
                ):
                    return hosts
                return hosts[:16]
            return hosts or [raw_target]
        return [raw_target]

    def run_enum4linux(self):
        raw_target = self.enum_target.get().strip()
        if not raw_target:
            messagebox.showwarning("Atenció", "Introdueix una IP, hostname o rang CIDR.")
            return

        try:
            targets = self._expand_enum_targets(raw_target)
        except ValueError as e:
            messagebox.showerror("Objectiu invàlid", f"Format d'IP o CIDR incorrecte: {e}")
            return

        flags = []
        if self.enum_opt_all.get():
            flags.append("-a")
        else:
            if self.enum_opt_users.get():
                flags.append("-U")
            if self.enum_opt_groups.get():
                flags.append("-G")
            if self.enum_opt_shares.get():
                flags.append("-S")
            if self.enum_opt_os.get():
                flags.extend(["-o", "-P"])
            if self.enum_opt_rid.get():
                flags.append("-r")
            if not flags:
                flags.append("-a")

        self.enum_stop_flag = False
        self.enum_raw.delete("1.0", "end")
        self.tree_enum.delete(*self.tree_enum.get_children())
        self.btn_enum.state(["disabled"])
        self.btn_enum_stop.state(["!disabled"])
        self.set_status(f"Executant enum4linux sobre {raw_target}...", ACCENT)

        def worker():
            all_hosts_data = []
            try:
                for idx, host in enumerate(targets, 1):
                    if self.enum_stop_flag:
                        break
                    cmd = ["enum4linux"] + flags + [host]
                    self.after(0, self._append_enum_raw,
                               f"\n{'='*60}\n[*] ({idx}/{len(targets)}) Executant: {' '.join(cmd)}\n{'='*60}\n")
                    self.after(0, lambda h=host, i=idx, n=len(targets):
                               self.set_status(f"Enum4linux ({i}/{n}): analitzant {h}...", ACCENT))

                    self.enum_proc = subprocess.Popen(
                        cmd,
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        bufsize=1
                    )
                    captured = []
                    for line in iter(self.enum_proc.stdout.readline, ""):
                        if line:
                            captured.append(line)
                            self.after(0, self._append_enum_raw, line)
                    self.enum_proc.stdout.close()
                    self.enum_proc.wait()

                    parsed = self._parse_enum4linux_output(host, "".join(captured))
                    all_hosts_data.append(parsed)

                report = {
                    "target_input": raw_target,
                    "flags": flags,
                    "hosts": all_hosts_data
                }
                self.after(0, lambda: self._enum4linux_ok(report, save_db=True))
            except FileNotFoundError:
                err_msg = (
                    "\n[!] ERROR: No s'ha trobat 'enum4linux' al sistema.\n"
                    "Instal·la'l amb: sudo apt install enum4linux\n"
                )
                self.after(0, lambda: self._append_enum_raw(err_msg))
                self.after(0, lambda: self.set_status("Error: enum4linux no instal·lat.", ERR))
                self.after(0, lambda: messagebox.showerror("Error Enum4linux", "No s'ha trobat 'enum4linux' al PATH."))
            except Exception as e:
                self.after(0, lambda e=e: self._append_enum_raw(f"\n[Error]: {e}\n"))
                self.after(0, lambda: self.set_status("Error en l'execució d'enum4linux.", ERR))
            finally:
                self.enum_proc = None
                self.after(0, lambda: self.btn_enum.state(["!disabled"]))
                self.after(0, lambda: self.btn_enum_stop.state(["disabled"]))

        threading.Thread(target=worker, daemon=True).start()

    def stop_enum4linux(self):
        self.enum_stop_flag = True
        if self.enum_proc and self.enum_proc.poll() is None:
            self.enum_proc.terminate()
            self._append_enum_raw("\n[!] Enumeració aturada per l'usuari.\n")
            self.set_status("Enum4linux aturat.", ERR)

    def _append_enum_raw(self, text):
        self.enum_raw.insert("end", text)
        self.enum_raw.see("end")

    @staticmethod
    def _parse_enum4linux_output(host, text):
        clean = re.sub(r"\x1b\[[0-9;]*m", "", text)

        domain_m = re.search(r"Got domain/workgroup name:\s*(.+)", clean)
        os_m = re.search(r"OS=\[([^\]]+)\]\s*Server=\[([^\]]+)\]", clean)
        null_ok = bool(re.search(r"allows sessions using username '', password ''", clean, re.I))

        users = sorted(set(re.findall(r"user:\[([^\]]+)\]\s*rid:\[([^\]]+)\]", clean)))
        rid_users = sorted(set(re.findall(r"S-1-5-[\d-]+\s+([^\s(]+)\s+\(Local User\)", clean)))
        groups = sorted(set(re.findall(r"group:\[([^\]]+)\]\s*rid:\[([^\]]+)\]", clean)))

        shares = []
        for m in re.finditer(r"^\s*([A-Za-z0-9_$.\-]+)\s+(Disk|IPC|Printer)\s*(.*)$", clean, re.M):
            sname, stype, comment = m.group(1), m.group(2), m.group(3).strip()
            if sname.lower() not in ("sharename", "---------"):
                shares.append({"name": sname, "type": stype, "comment": comment, "accessible": False})

        accessible_shares = set(re.findall(r"//[^/]+/([^\s]+)\s+Mapping:\s*OK", clean))
        for sh in shares:
            if sh["name"] in accessible_shares:
                sh["accessible"] = True

        pwd_policy = []
        for pat, label in (
            (r"Minimum password length:\s*(\S+)", "Longitud mínima contrasenya"),
            (r"Password Complexity Flags:\s*(\S+)", "Complexitat contrasenya"),
            (r"Account Lockout Threshold:\s*(\S+)", "Llindar de bloqueig"),
        ):
            pm = re.search(pat, clean)
            if pm:
                pwd_policy.append({"rule": label, "value": pm.group(1)})

        return {
            "host": host,
            "domain": domain_m.group(1).strip() if domain_m else "Desconegut",
            "os": f"{os_m.group(1)} ({os_m.group(2)})" if os_m else "No detectat",
            "null_session": null_ok,
            "users": [{"name": u, "rid": r} for u, r in users],
            "rid_users": rid_users,
            "groups": [{"name": g, "rid": r} for g, r in groups],
            "shares": shares,
            "password_policy": pwd_policy,
        }

    def _enum4linux_ok(self, report, save_db=True):
        self.last_enum_report = report
        self.btn_enum_export.state(["!disabled"])
        self.tree_enum.delete(*self.tree_enum.get_children())

        total_users = total_shares = total_sensitive = 0
        domains = []

        for h in report.get("hosts", []):
            host_ip = h.get("host", "?")
            dom = h.get("domain", "Desconegut")
            if dom != "Desconegut":
                domains.append(dom)

            h_node = self.tree_enum.insert(
                "", "end", text=f"Host: {host_ip}  (Domini: {dom})",
                values=("", h.get("os", "")), tags=("cat",), open=True
            )

            if h.get("null_session"):
                total_sensitive += 1
                self.tree_enum.insert(
                    h_node, "end", text="Sessió Nul·la (Null Session)",
                    values=("SENSIBLE", "El servidor permet connexions anònimes sense credencials."),
                    tags=("fail",)
                )
            else:
                self.tree_enum.insert(
                    h_node, "end", text="Sessió Nul·la (Null Session)",
                    values=("OK", "No s'ha detectat accés anònim obert."),
                    tags=("ok",)
                )

            shares = h.get("shares", [])
            total_shares += len(shares)
            sh_node = self.tree_enum.insert(
                h_node, "end", text=f"Comparticions / Shares ({len(shares)})",
                values=("", ""), tags=("cat",), open=bool(shares)
            )
            for sh in shares:
                is_sens = sh.get("accessible") or sh["name"].upper() in ("ADMIN$", "C$", "SYSVOL", "NETLOGON")
                if is_sens:
                    total_sensitive += 1
                st_lbl = "SENSIBLE" if is_sens else "INFO"
                tag = "fail" if is_sens else "ok"
                det = f"Tipus: {sh['type']}"
                if sh.get("accessible"):
                    det += " · ACCÉS PERMÈS (Mapping: OK)"
                if sh.get("comment"):
                    det += f" · {sh['comment']}"
                self.tree_enum.insert(sh_node, "end", text=sh["name"], values=(st_lbl, det), tags=(tag,))

            users = h.get("users", [])
            rid_users = h.get("rid_users", [])
            total_users += len(users) + len(rid_users)
            u_node = self.tree_enum.insert(
                h_node, "end", text=f"Usuaris enumerats ({len(users) + len(rid_users)})",
                values=("", ""), tags=("cat",), open=bool(users or rid_users)
            )
            for u in users:
                is_adm = any(k in u["name"].lower() for k in ("admin", "root", "backup", "svc"))
                if is_adm:
                    total_sensitive += 1
                self.tree_enum.insert(
                    u_node, "end", text=u["name"],
                    values=("SENSIBLE" if is_adm else "AVÍS", f"RID: {u['rid']}"),
                    tags=("fail" if is_adm else "warn",)
                )
            for ru in rid_users:
                self.tree_enum.insert(
                    u_node, "end", text=ru,
                    values=("AVÍS", "Detectat mitjançant RID Cycling"), tags=("warn",)
                )

            groups = h.get("groups", [])
            g_node = self.tree_enum.insert(
                h_node, "end", text=f"Grups ({len(groups)})",
                values=("", ""), tags=("cat",), open=False
            )
            for g in groups:
                self.tree_enum.insert(g_node, "end", text=g["name"],
                                      values=("INFO", f"RID: {g['rid']}"), tags=("ok",))

            pols = h.get("password_policy", [])
            if pols:
                p_node = self.tree_enum.insert(
                    h_node, "end", text="Política de contrasenyes",
                    values=("", ""), tags=("cat",), open=True
                )
                for p in pols:
                    weak = p["value"].lower() in ("0", "none", "disabled")
                    if weak:
                        total_sensitive += 1
                    self.tree_enum.insert(
                        p_node, "end", text=p["rule"],
                        values=("SENSIBLE" if weak else "OK", p["value"]),
                        tags=("fail" if weak else "ok",)
                    )

        dom_str = ", ".join(sorted(set(domains))) if domains else "No detectat"
        self.lbl_enum_target.configure(text=f"{report.get('target_input', '—')}  ·  Domini: {dom_str}")
        self.lbl_enum_stats.configure(
            text=f"Hosts: {len(report.get('hosts', []))}   ·   Usuaris: {total_users}   ·   "
                 f"Shares: {total_shares}   ·   Troballes sensibles: {total_sensitive}"
        )

        if save_db:
            self._save_enum_audit_db(
                report.get("target_input", ""), dom_str, total_users, total_shares, total_sensitive, report
            )
            self.set_status(f"✔ Enum4linux completat i desat a {DB_PATH.name}.", OK)
        else:
            self.set_status("✔ Informe històric d'Enum4linux carregat.", ACCENT)

    def export_enum_report(self):
        if not self.last_enum_report:
            return
        safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", self.last_enum_report.get("target_input", "host"))
        path = filedialog.asksaveasfilename(
            defaultextension=".json",
            initialfile=f"enum4linux_{safe_name}.json",
            filetypes=[("Fitxer JSON", "*.json")]
        )
        if not path:
            return
        with open(path, "w", encoding="utf-8") as fp:
            json.dump(self.last_enum_report, fp, indent=2, ensure_ascii=False)
        self.set_status(f"✔ Informe Enum4linux exportat a {Path(path).name}.", OK)

    def show_enum_history(self):
        win = tk.Toplevel(self)
        win.title("Historial d'Enumeracions Enum4linux (SQLite)")
        win.geometry("780x440")
        win.configure(bg=BG)

        tk.Label(win, text="Historial d'Enumeracions Enum4linux", bg=BG, fg=FG,
                 font=FONT_H2).pack(anchor="w", padx=16, pady=(14, 2))
        tk.Label(win, text="Fes doble clic sobre un registre per carregar-lo a la vista principal.",
                 bg=BG, fg=MUTED, font=FONT_SM).pack(anchor="w", padx=16, pady=(0, 10))

        wrap = tk.Frame(win, bg=PANEL, highlightbackground=BORDER_HL, highlightthickness=1)
        wrap.pack(fill="both", expand=True, padx=16, pady=(0, 16))

        cols = ("id", "ts", "target", "domain", "resum")
        tree = ttk.Treeview(wrap, columns=cols, show="headings")
        for c, t, w in (("id", "ID", 45), ("ts", "Data i hora", 145),
                        ("target", "Objectiu", 150), ("domain", "Domini", 150),
                        ("resum", "Usuaris / Shares / Sensibles", 210)):
            tree.heading(c, text=t)
            tree.column(c, width=w, anchor="w")
        sb = ttk.Scrollbar(wrap, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=sb.set)
        tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute(
                "SELECT id, timestamp, target, domain, users_count, shares_count, sensitive_count "
                "FROM enum4linux_audits ORDER BY id DESC LIMIT 50"
            ).fetchall()

        for r in rows:
            tree.insert("", "end", values=(
                r[0], r[1], r[2], r[3] or "—", f"{r[4]} / {r[5]} / {r[6]}"
            ))

        def load_selected(_event=None):
            sel = tree.selection()
            if not sel:
                return
            audit_id = tree.item(sel[0], "values")[0]
            with sqlite3.connect(DB_PATH) as conn:
                row = conn.execute(
                    "SELECT raw_json FROM enum4linux_audits WHERE id = ?", (audit_id,)
                ).fetchone()
            if row:
                self._enum4linux_ok(json.loads(row[0]), save_db=False)
                win.destroy()

        tree.bind("<Double-1>", load_selected)

    # ------------------------------ Barra d'estat ------------------------------
    def _build_statusbar(self):
        bar = tk.Frame(self, bg=SIDEBAR, highlightbackground=BORDER, highlightthickness=1)
        bar.pack(fill="x", side="bottom")
        self.status_dot = tk.Label(bar, text="●", bg=SIDEBAR, fg=OK, font=FONT, padx=12)
        self.status_dot.pack(side="left")
        self.status_lbl = tk.Label(bar, textvariable=self.status, bg=SIDEBAR,
                                   fg=MUTED, font=FONT_SM, anchor="w", pady=7)
        self.status_lbl.pack(side="left", fill="x", expand=True)
        tk.Label(bar, text=f"© {COMPANY}  ·  Security Audit Suite", bg=SIDEBAR,
                 fg=MUTED, font=FONT_SM, padx=16).pack(side="right")

    def set_status(self, msg, color=MUTED):
        self.status.set(msg)
        self.status_lbl.configure(fg=color)
        self.status_dot.configure(fg=OK if color == MUTED else color)

    # ------------------------------ Utilitats Shodan ------------------------------
    def _get_api(self):
        key = self.api_key.get().strip()
        if not key:
            messagebox.showwarning("API Key", "Introdueix la teva clau API de Shodan.")
            return None
        return shodan.Shodan(key)

    def _run_async(self, fn, on_ok, on_err, button):
        button.state(["disabled"])

        def worker():
            try:
                res = fn()
                self.after(0, lambda: (button.state(["!disabled"]), on_ok(res)))
            except Exception as e:
                self.after(0, lambda e=e: (button.state(["!disabled"]), on_err(e)))

        threading.Thread(target=worker, daemon=True).start()

    @staticmethod
    def _friendly_error(e):
        msg = str(e)
        if isinstance(e, shodan.APIError):
            if "No information available" in msg:
                return "Shodan no té informació d'aquesta IP."
            if "Invalid API key" in msg:
                return "Clau API invàlida."
            if "Requires membership" in msg or "403" in msg:
                return "Aquesta funció requereix un pla de pagament de Shodan."
        return f"Error: {msg}"

    # ------------------------------ Funció Shodan Host ------------------------------
    def lookup_host(self):
        ip = self.ip_entry.get().strip()
        try:
            addr = ipaddress.ip_address(ip)
        except ValueError:
            messagebox.showerror("IP no vàlida", "Introdueix una adreça IP vàlida.")
            return
        if not addr.is_global:
            messagebox.showerror("IP no pública", "Cal una adreça IP pública.")
            return
        self.set_status(f"Consultant {ip} a Shodan…", ACCENT)
        self._run_async(lambda: self._fetch_host(ip), self._host_ok, self._host_err, self.btn_host)

    def _fetch_host(self, ip):
        key = self.api_key.get().strip()
        if key:
            try:
                host = shodan.Shodan(key).host(ip)
                host["_source"] = "API de Shodan (clau)"
                return host
            except shodan.APIError as e:
                if "No information available" in str(e):
                    raise
        return self._internetdb(ip)

    @staticmethod
    def _internetdb(ip):
        try:
            req = urllib.request.Request(
                f"https://internetdb.shodan.io/{ip}",
                headers={'User-Agent': 'Mozilla/5.0'}
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                d = json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise shodan.APIError("No information available for that IP.")
            raise
        return {"ip_str": d.get("ip", ip), "hostnames": d.get("hostnames", []),
                "ports": d.get("ports", []), "cpes": d.get("cpes", []),
                "vulns": d.get("vulns", []), "data": [],
                "_source": "InternetDB (gratuït, sense clau)"}

    @staticmethod
    def _cpe_name(cpe):
        parts = cpe.replace("cpe:/", "").replace("cpe:2.3:", "").split(":")
        return " ".join(p for p in parts[1:4] if p and p != "*") or cpe

    def _host_ok(self, host):
        self.lbl_ip.configure(text=host.get("ip_str", "—"))
        hostnames = host.get("hostnames") or []
        self.lbl_hosts.configure(text=", ".join(hostnames) if hostnames else "Cap")
        ports = sorted(host.get("ports", []))
        self.lbl_ports.configure(text=", ".join(map(str, ports)) if ports else "Cap")

        self.tree_host.delete(*self.tree_host.get_children())
        self.host_banners.clear()

        cpes = [self._cpe_name(c) for c in host.get("cpes", [])]
        vulns = host.get("vulns", [])
        self.lbl_sw.configure(text=", ".join(cpes) if cpes else "—")
        self.lbl_vulns.configure(
            text=(", ".join(vulns[:8]) + (" …" if len(vulns) > 8 else "")) if vulns else "—")
        self.lbl_src.configure(text=host.get("_source", "—"))

        if host.get("data"):
            for item in sorted(host["data"], key=lambda d: d.get("port", 0)):
                service = item.get("product") or item.get("_shodan", {}).get("module") or "Desconegut"
                iid = self.tree_host.insert("", "end", values=(
                    item.get("port", ""), item.get("transport", "tcp"),
                    service, item.get("version", "") or "—"))
                self.host_banners[iid] = item.get("data", "").strip() or "(sense banner)"
            self._set_banner("")
        else:
            for port in ports:
                try:
                    guess = socket.getservbyport(port, "tcp")
                except OSError:
                    guess = "desconegut"
                iid = self.tree_host.insert("", "end", values=(
                    port, "tcp", f"{guess} (deduït pel port)", "—"))
                self.host_banners[iid] = ("Banner no disponible amb el pla gratuït.\n"
                                          "Consulta el camp «Software (CPE)» per veure els productes detectats.")
            self._set_banner("Selecciona un port per veure el detall.")
        self.set_status(f"✔ {len(ports)} ports oberts trobats.", OK)

    def _host_err(self, e):
        self.set_status(self._friendly_error(e), ERR)
        messagebox.showerror("Error", self._friendly_error(e))

    def _show_banner(self, _event=None):
        sel = self.tree_host.selection()
        if sel:
            self._set_banner(self.host_banners.get(sel[0], ""))

    def _set_banner(self, text):
        self.banner_txt.configure(state="normal")
        self.banner_txt.delete("1.0", "end")
        self.banner_txt.insert("1.0", text)
        self.banner_txt.configure(state="disabled")

    # ------------------------------ Funció Shodan Search ------------------------------
    def search_service(self):
        q = self.q_entry.get().strip()
        if not q:
            messagebox.showwarning("Cerca", "Introdueix un servei o producte.")
            return

        limit = int(self.limit.get())
        self.set_status(f"Cercant «{q}» a Shodan…", ACCENT)

        def do_search():
            key = self.api_key.get().strip()
            total_count = 0

            if key:
                try:
                    api = shodan.Shodan(key)
                    res = api.search(q, limit=limit)
                    if res.get("matches"):
                        return {"matches": res["matches"][:limit], "total": res.get("total", len(res["matches"]))}
                except Exception:
                    try:
                        total_count = shodan.Shodan(key).count(q).get("total", 0)
                    except Exception:
                        pass

            try:
                url = f"https://www.shodan.io/search?query={quote(q)}"
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
                with urllib.request.urlopen(req, timeout=12) as resp:
                    html = resp.read().decode('utf-8', errors='ignore')

                ips = re.findall(r'/host/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})', html)
                ports = re.findall(r'class="port"[^>]*>(\d+)</span>', html)
                if not ports:
                    ports = re.findall(r':(\d{2,5})', html)

                orgs = re.findall(r'class="title text-dark">\s*([^\n<]+)\s*</a>', html)
                if not orgs:
                    orgs = re.findall(r'class="text-secondary font-weight-bold">\s*([^\n<]+)\s*</span>', html)

                seen = set()
                unique_ips = []
                for ip in ips:
                    if ip not in seen:
                        seen.add(ip)
                        unique_ips.append(ip)

                matches = []
                for i, ip in enumerate(unique_ips[:limit]):
                    port = ports[i] if i < len(ports) else "80"
                    org = orgs[i].strip() if i < len(orgs) else "ISP / Org Pública"
                    matches.append({"ip_str": ip, "port": port, "org": org})

                if matches:
                    return {"matches": matches[:limit], "total": total_count or len(unique_ips)}
            except Exception:
                pass

            if total_count > 0:
                return {"matches": [], "total": total_count}

            raise shodan.APIError("No s'han trobat resultats.")

        self._run_async(do_search, lambda r: self._search_ok(r, limit),
                        self._search_err, self.btn_search)

    def _search_ok(self, res, limit):
        self.tree_search.delete(*self.tree_search.get_children())
        matches = res.get("matches", [])
        sliced_matches = matches[:limit]

        for m in sliced_matches:
            org = m.get("org") or m.get("isp") or "No disponible"
            self.tree_search.insert("", "end", values=(m.get("ip_str", ""), m.get("port", ""), org))

        total = res.get("total", len(sliced_matches))
        self.lbl_total.configure(
            text=f"Total de resultats trobats: {total:,}  ·  Doble clic sobre una IP per consultar-la")

        if sliced_matches:
            self.set_status(f"✔ Mostrant {len(sliced_matches)} resultats de limit ({limit}).", OK)
        else:
            self.set_status("L'API de Shodan requereix membresia de pagament per retornar la llista d'IPs.", ERR)

    def _search_err(self, e):
        self.set_status(self._friendly_error(e), ERR)
        messagebox.showerror("Error", self._friendly_error(e))

    def _send_ip_to_host(self, event=None):
        if event and self.tree_search.identify_region(event.x, event.y) != "cell":
            return
        sel = self.tree_search.selection()
        if not sel:
            return
        ip = str(self.tree_search.item(sel[0], "values")[0]).strip()
        if not ip:
            return

        self.ip_entry.delete(0, "end")
        self.ip_entry.insert(0, ip)
        self.shodan_nb.select(self.tab_host)
        self.lookup_host()


if __name__ == "__main__":
    MainApp().mainloop()
