# MFS Security Audit & Recon Suite

Documentació tècnica i manual d'usuari de l'aplicació **MFS s.l. · Security Audit & Recon Suite**, una interfície gràfica (Tkinter) que centralitza eines de reconeixement i auditoria de seguretat: Shodan, The Harvester, Nmap, SSH-Audit i Enum4linux.

> ⚠️ **Avís legal.** Aquesta eina només s'ha d'utilitzar sobre sistemes propis o amb **autorització explícita per escrit**. L'escaneig o l'enumeració de sistemes aliens sense permís pot ser il·legal.

---

## Com completar aquesta documentació

Totes les captures ja estan referenciades al document amb la ruta `docs/img/NN-nom.png`. Només cal:

1. Crear la carpeta `docs/img/` al costat d'aquest fitxer.
2. Fer cada captura i desar-la amb **exactament** el nom de la taula següent.

| # | Fitxer | Què hi ha de sortir |
|---|--------|---------------------|
| 1 | `01-vista-general.png` | Finestra completa de l'app en arrencar |
| 2 | `02-capcalera-api-key.png` | Capçalera amb el camp de la API Key |
| 3 | `03-shodan-host.png` | Pestanya *Consulta d'Host* amb un resultat |
| 4 | `04-shodan-banner.png` | Un port seleccionat mostrant el banner |
| 5 | `05-shodan-cerca.png` | Pestanya *Cerca de serveis* amb resultats |
| 6 | `06-harvester-config.png` | Pantalla de The Harvester abans d'executar |
| 7 | `07-harvester-sortida.png` | The Harvester amb sortida a la consola |
| 8 | `08-nmap-config.png` | Pantalla de Nmap amb les opcions |
| 9 | `09-nmap-sortida.png` | Nmap amb resultats a la consola |
| 10 | `10-ssh-config.png` | Pantalla de SSH-Audit abans d'auditar |
| 11 | `11-ssh-resultats.png` | Arbre de resultats de SSH-Audit |
| 12 | `12-ssh-historial.png` | Finestra d'historial d'SSH |
| 13 | `13-enum-config.png` | Pantalla d'Enum4linux amb les opcions |
| 14 | `14-enum-resultats.png` | Pestanya *Resultats Estructurats* |
| 15 | `15-enum-raw.png` | Pestanya *Sortida Completa (Raw)* |
| 16 | `16-enum-historial.png` | Finestra d'historial d'Enum4linux |
| 17 | `17-barra-estat.png` | Barra d'estat amb un missatge (verd o vermell) |

---

## Índex

1. [Visió general](#1-visió-general)
2. [Requisits i instal·lació](#2-requisits-i-installació)
3. [Posada en marxa](#3-posada-en-marxa)
4. [Estructura de la interfície](#4-estructura-de-la-interfície)
5. [Mòdul 1 · Shodan Recon](#5-mòdul-1--shodan-recon)
6. [Mòdul 2 · The Harvester](#6-mòdul-2--the-harvester)
7. [Mòdul 3 · Nmap Scanner](#7-mòdul-3--nmap-scanner)
8. [Mòdul 4 · SSH-Audit](#8-mòdul-4--ssh-audit)
9. [Mòdul 5 · Enum4linux](#9-mòdul-5--enum4linux)
10. [Base de dades i informes](#10-base-de-dades-i-informes)
11. [Arquitectura interna](#11-arquitectura-interna)
12. [Resolució de problemes](#12-resolució-de-problemes)
13. [Bones pràctiques de seguretat](#13-bones-pràctiques-de-seguretat)

---

## 1. Visió general

L'aplicació agrupa cinc mòduls en una sola finestra, amb una barra lateral per canviar-ne i una barra d'estat inferior que informa del progrés de cada operació.

| Mòdul | Eina | Finalitat |
|-------|------|-----------|
| Shodan Recon | API de Shodan / InternetDB | Consulta d'IP públiques, serveis exposats, banners i vulnerabilitats |
| The Harvester | `theHarvester` | Recopilació OSINT de subdominis, correus i hosts |
| NMAP Scanner | `nmap` | Descobriment d'hosts, ports, versions i vulnerabilitats (NSE) |
| SSH-Audit | `ssh-audit` | Auditoria criptogràfica de servidors SSH |
| Enum4linux | `enum4linux` | Enumeració SMB/NetBIOS (usuaris, grups, shares, polítiques) |

Característiques transversals:

- Execució **asíncrona**: la interfície no es bloqueja mentre corren les eines.
- Sortida en **temps real** per als mòduls basats en subprocessos.
- **Historial persistent** en SQLite per a SSH-Audit i Enum4linux.
- **Exportació a JSON** dels informes.
- Tema fosc amb tipografies que s'adapten al sistema (Windows, macOS i Linux).

![Vista general de l'aplicació](docs/img/01-vista-general.png)

---

## 2. Requisits i instal·lació

### Programari

| Component | Detall |
|-----------|--------|
| Python | 3.8 o superior, amb Tkinter |
| Biblioteques Python | `shodan`, `pillow` (opcional), `ssh-audit` |
| Eines del sistema | `nmap`, `enum4linux` (han d'estar al `PATH`) |
| The Harvester | `theHarvester` (al venv o al `PATH`) |

### Instal·lació

```bash
# Biblioteques Python
pip install shodan pillow ssh-audit

# The Harvester
pip install git+https://github.com/laramies/theHarvester.git

# Eines del sistema (Debian/Ubuntu)
sudo apt install nmap enum4linux python3-tk
```

> `pillow` és opcional: serveix per mostrar el logotip amb millor qualitat. Sense ell, l'app fa servir `tkinter.PhotoImage`.

### Fitxers de l'aplicació

| Fitxer | Descripció |
|--------|------------|
| `app.py` | Aplicació principal |
| `logo.png` | *(Opcional)* Logotip mostrat a la capçalera i com a icona de la finestra |
| `ssh_audits.db` | Base de dades SQLite, creada automàticament al primer inici |

---

## 3. Posada en marxa

```bash
python3 app.py
```

### Configuració de la API Key de Shodan

La clau es pot indicar de tres maneres, per ordre de prioritat:

1. **Variable d'entorn** `SHODAN_API_KEY`.
2. **Constant** `DEFAULT_API_KEY` dins de `app.py`.
3. **Camp de la capçalera** de l'aplicació (es pot canviar en qualsevol moment).

El botó 👁 al costat del camp mostra o amaga la clau.

![Capçalera amb el camp de la API Key](docs/img/02-capcalera-api-key.png)

> Si el camp queda buit, la consulta d'hosts fa servir automàticament el servei gratuït **InternetDB** de Shodan, amb informació més limitada.

---

## 4. Estructura de la interfície

| Zona | Contingut |
|------|-----------|
| **Capçalera** | Logotip, nom de l'empresa, descripció de la suite i camp de la API Key |
| **Barra lateral** | Navegació entre els cinc mòduls (el mòdul actiu es ressalta amb una barra d'accent) |
| **Àrea principal** | Pàgina del mòdul seleccionat |
| **Barra d'estat** | Missatge d'estat de l'última operació, amb color segons el resultat |

### Codi de colors de la barra d'estat

| Color | Significat |
|-------|------------|
| 🔵 Blau | Operació en curs |
| 🟢 Verd | Operació finalitzada correctament |
| 🔴 Vermell | Error o aturada |
| ⚪ Gris | Informació neutra |

![Barra d'estat](docs/img/17-barra-estat.png)

---

## 5. Mòdul 1 · Shodan Recon

Ofereix dues pestanyes: **Consulta d'Host** i **Cerca de serveis**.

### 5.1 Consulta d'Host

Permet consultar tot el que Shodan sap d'una adreça IP **pública**.

**Passos**

1. Escriu una IP pública al camp *Adreça IP pública*.
2. Prem **Consultar** (o `Enter`).
3. Revisa la fitxa i la taula de ports.

**Validacions**

- Si el text no és una IP vàlida, es mostra l'error *IP no vàlida*.
- Si l'IP és privada o reservada (p. ex. `192.168.x.x`), es mostra *IP no pública*.

**Fitxa de resultats**

| Camp | Contingut |
|------|-----------|
| Adreça IP | IP consultada |
| Hostnames | Noms de host associats |
| Ports oberts | Llista de ports detectats |
| Software (CPE) | Productes identificats |
| Vulnerabilitats | CVE detectades (s'ensenyen les 8 primeres i `…` si n'hi ha més) |
| Font de dades | *API de Shodan (clau)* o *InternetDB (gratuït, sense clau)* |

**Taula de serveis**

| Columna | Descripció |
|---------|------------|
| Port | Número de port |
| Protocol | `tcp` / `udp` |
| Servei / Producte | Producte detectat o, sense detall, el servei deduït pel port |
| Versió | Versió del producte, si es coneix |

En seleccionar una fila, el **banner** del port apareix al quadre inferior.

![Consulta d'host](docs/img/03-shodan-host.png)

![Banner del port seleccionat](docs/img/04-shodan-banner.png)

**Lògica de font de dades**

1. Si hi ha clau, es consulta l'API de Shodan.
2. Si l'API respon que no hi ha informació d'aquesta IP, es mostra l'error corresponent.
3. Per a qualsevol altre error de l'API (p. ex. pla sense permisos) o si no hi ha clau, es fa servir **InternetDB**.

> Amb InternetDB no hi ha banners: els serveis es dedueixen pel número de port i es mostra un avís al quadre de banner.

### 5.2 Cerca de serveis

Cerca dispositius que exposen un servei o producte concret (p. ex. `proftpd`, `nginx`, `webcam`).

**Passos**

1. Escriu el servei o producte al camp *Servei / producte*.
2. Tria el nombre de resultats (**5** o **10**).
3. Prem **Cercar** (o `Enter`).

**Columnes:** Adreça IP · Port · Organització / ISP.

**Mecanisme de cerca (per ordre)**

1. API de Shodan (`search`), si hi ha clau.
2. Si falla, es recupera el recompte total (`count`) i s'intenta obtenir la llista des de la pàgina web de Shodan.
3. Si només hi ha recompte, es mostra el total sense llista i un avís que la llista requereix pla de pagament.

Sota la taula apareix el **total de resultats trobats**.

> 💡 **Doble clic** sobre una fila envia la IP a la pestanya *Consulta d'Host* i llança la consulta automàticament.

![Cerca de serveis](docs/img/05-shodan-cerca.png)

---

## 6. Mòdul 2 · The Harvester

Recopilació OSINT (*Open Source Intelligence*) de subdominis, correus electrònics i hosts públics d'un domini.

### Paràmetres

| Paràmetre | Opció de l'eina | Descripció |
|-----------|-----------------|------------|
| Domini objectiu | `-d` | Domini a investigar |
| Font de dades | `-b` | `duckduckgo`, `bing`, `crtsh`, `google`, `linkedin`, `all` |
| Guardar resultats en fitxer | `-f` | Casella opcional; activa el camp *Nom fitxer* |
| Nom fitxer | `-f <nom>` | Nom base del fitxer de sortida |

El límit de resultats s'envia sempre com a `-l 500`.

![Configuració de The Harvester](docs/img/06-harvester-config.png)

### Execució

Prem **▶ Executar The Harvester**. L'aplicació:

1. Localitza l'executable `theHarvester` (primer al directori del Python en ús, i si no, al `PATH`).
2. Mostra l'ordre exacta que executa.
3. Mostra la sortida **línia a línia i en temps real** a la consola.
4. Desactiva el botó mentre dura l'execució (pot trigar entre 15 i 40 segons).

![Sortida de The Harvester](docs/img/07-harvester-sortida.png)

### Gestió d'errors

| Situació | Comportament |
|----------|--------------|
| Domini buit | Avís *Introdueix un domini vàlid* |
| Fitxer activat sense nom | Avís *Introdueix un nom per al fitxer* |
| `theHarvester` no instal·lat | Missatge a la consola amb la comanda d'instal·lació |
| Codi de sortida ≠ 0 | Estat en vermell amb el codi retornat |

---

## 7. Mòdul 3 · Nmap Scanner

Descobriment d'hosts actius, ports oberts, detecció de versions i scripts NSE de vulnerabilitats.

### Paràmetres

| Paràmetre | Descripció |
|-----------|------------|
| Objectiu | IP, rang (`192.168.1.1-50`), xarxa CIDR (`192.168.1.0/24`) o domini |
| Modalitat d'escaneig | Veure taula següent |
| Abast de ports | Top 1000 (per defecte), port o rang concret (`-p`), o tots (`-p-`) |
| Port / Rang | Actiu només si l'abast és *Port concret o rang* (p. ex. `80,443` o `1-1000`) |

**Modalitats**

| Opció | Ordre generada |
|-------|----------------|
| 1. Descobriment d'hosts actius | `nmap -sn <objectiu>` |
| 2. Escaneig de ports oberts | `nmap --open [ports] <objectiu>` |
| 3. Serveis i versions | `nmap -sV [ports] <objectiu>` |
| 4. Vulnerabilitats | `nmap -sV --script vuln [ports] <objectiu>` |

> En la modalitat 1 els controls de ports es desactiven automàticament, perquè no apliquen.

![Configuració de Nmap](docs/img/08-nmap-config.png)

### Execució i aturada

- **▶ Executar Nmap** llança l'escaneig i en mostra la sortida en temps real.
- **■ Aturar** (actiu només durant l'escaneig) finalitza el procés.

**Interpretació del codi de sortida**

| Codi | Missatge a la barra d'estat |
|------|-----------------------------|
| 0 | ✔ Escaneig finalitzat correctament |
| 1, 15, -15 | Escaneig aturat o finalitzat amb avisos |
| Altres | Nmap finalitzat amb codi N (error) |

![Sortida de Nmap](docs/img/09-nmap-sortida.png)

> Alguns tipus d'escaneig poden requerir privilegis elevats segons el sistema operatiu.

---

## 8. Mòdul 4 · SSH-Audit

Anàlisi criptogràfica d'un servidor SSH: algorismes obsolets o febles, CVE conegudes i recomanacions d'enduriment.

### Paràmetres

| Paràmetre | Descripció |
|-----------|------------|
| Servidor SSH | IP o hostname |
| Port | Per defecte `22`; s'ha de situar entre 1 i 65535 |

Botons: **▶ Auditar SSH**, **Exportar JSON** (activat després d'una auditoria) i **Historial (BD)**.

![Configuració de SSH-Audit](docs/img/10-ssh-config.png)

### Funcionament

L'app executa `ssh-audit -j -p <port> <servidor>` amb un temps màxim de **30 segons**, interpreta la sortida JSON i la mostra en una vista jeràrquica.

### Resultats

**Resum superior:** servidor objectiu, banner SSH i recompte `FAIL · WARN · OK · CVEs`.

**Arbre jeràrquic**

| Categoria | Contingut |
|-----------|-----------|
| Claus d'Host | Algorismes de clau de host (amb mida en bits) |
| Algorismes de Xifrat | Ciphers |
| Intercanvi de Claus | KEX |
| Codis d'Autenticació | MACs |
| Vulnerabilitats (CVEs) | CVE amb la seva puntuació CVSS |
| Recomanacions d'enduriment | Accions crítiques i avisos suggerits |

**Estat de cada element**

| Estat | Color | Significat |
|-------|-------|------------|
| `OK` | 🟢 Verd | Configuració correcta |
| `WARN` | 🟡 Groc | Avís |
| `FAIL` | 🔴 Vermell | Algorisme feble, CVE o recomanació crítica |

![Resultats de SSH-Audit](docs/img/11-ssh-resultats.png)

### Persistència i exportació

- Cada auditoria es **desa automàticament** a SQLite.
- **Exportar JSON** obre un diàleg per desar l'informe (`ssh_audit_<servidor>.json`).
- **Historial (BD)** mostra les **50 últimes** auditories. Amb **doble clic** es carrega un registre antic a la vista principal.

![Historial d'SSH-Audit](docs/img/12-ssh-historial.png)

### Gestió d'errors

| Situació | Comportament |
|----------|--------------|
| Servidor buit | Avís |
| Port invàlid | Error *Port invàlid* |
| `ssh-audit` no instal·lat | Error amb la comanda `pip install ssh-audit` |
| Sortida no JSON | Error amb un fragment de la sortida |
| Temps esgotat | Error de *time-out* |

---

## 9. Mòdul 5 · Enum4linux

Enumeració d'usuaris, grups, comparticions, sessions nul·les i polítiques en sistemes Windows/Samba (SMB/NetBIOS).

### Paràmetres

| Paràmetre | Descripció |
|-----------|------------|
| Objectiu | IP, hostname o rang CIDR |
| Complet (`-a`) | Executa totes les enumeracions |
| Usuaris (`-U`) | Enumera usuaris |
| Grups (`-G`) | Enumera grups |
| Shares (`-S`) | Enumera recursos compartits |
| Domini / SO (`-o -P`) | Informació del sistema i política de contrasenyes |
| RID Cycling (`-r`) | Detecta usuaris per cicle de RID |

> Si *Complet (-a)* està marcat, les altres opcions queden desactivades. Si cap opció queda seleccionada, s'usa `-a` per defecte.

![Configuració d'Enum4linux](docs/img/13-enum-config.png)

### Rangs CIDR

Quan l'objectiu és un rang, l'app el desplega en hosts i els processa **un darrere l'altre**. Si el rang conté **més de 32 hosts**, pregunta si es vol limitar l'enumeració **als 16 primers**.

El botó **■ Aturar** cancel·la l'enumeració en curs i la resta de hosts pendents.

### Resultats

**Resum superior:** objectiu i domini, i recompte `Hosts · Usuaris · Shares · Troballes sensibles`.

La zona de resultats té dues pestanyes:

**Resultats Estructurats.** Arbre per host amb:

- Sessió nul·la (*Null Session*)
- Comparticions / Shares
- Usuaris enumerats
- Grups
- Política de contrasenyes

![Resultats estructurats d'Enum4linux](docs/img/14-enum-resultats.png)

**Sortida Completa (Raw).** Sortida literal de l'eina, en temps real.

![Sortida completa d'Enum4linux](docs/img/15-enum-raw.png)

### Criteri de nivells

| Nivell | Color | Quan s'aplica |
|--------|-------|---------------|
| `SENSIBLE` | 🔴 Vermell | Veure llista següent |
| `AVÍS` | 🟡 Groc | Usuaris detectats que no són d'administració |
| `INFO` / `OK` | 🟢 Verd | Elements informatius o configuració correcta |

**Es marca com a `SENSIBLE`:**

- La **sessió nul·la** està permesa (accés anònim).
- Un share és **accessible** (`Mapping: OK`) o és un share administratiu (`ADMIN$`, `C$`, `SYSVOL`, `NETLOGON`).
- Un usuari conté `admin`, `root`, `backup` o `svc` al nom.
- La política de contrasenyes té valors febles (`0`, `none`, `disabled`).

### Persistència i exportació

Igual que SSH-Audit: desat automàtic a SQLite, **Exportar JSON** i **Historial (BD)** amb les 50 últimes enumeracions.

![Historial d'Enum4linux](docs/img/16-enum-historial.png)

### Gestió d'errors

| Situació | Comportament |
|----------|--------------|
| Objectiu buit | Avís |
| CIDR o IP mal formats | Error *Objectiu invàlid* |
| `enum4linux` no instal·lat | Error amb la comanda `sudo apt install enum4linux` |

---

## 10. Base de dades i informes

### Base de dades SQLite

Fitxer: `ssh_audits.db` (al mateix directori que `app.py`). Les taules es creen automàticament.

**Taula `ssh_audits`**

| Camp | Tipus | Descripció |
|------|-------|------------|
| `id` | INTEGER (PK) | Identificador autoincremental |
| `timestamp` | TEXT | Data i hora (`YYYY-MM-DD HH:MM:SS`) |
| `target` | TEXT | Servidor auditat |
| `port` | INTEGER | Port |
| `banner` | TEXT | Banner SSH |
| `fail_count` | INTEGER | Nombre de FAIL |
| `warn_count` | INTEGER | Nombre de WARN |
| `ok_count` | INTEGER | Nombre d'OK |
| `raw_json` | TEXT | Informe complet en JSON |

**Taula `enum4linux_audits`**

| Camp | Tipus | Descripció |
|------|-------|------------|
| `id` | INTEGER (PK) | Identificador autoincremental |
| `timestamp` | TEXT | Data i hora |
| `target` | TEXT | Objectiu introduït |
| `domain` | TEXT | Domini/workgroup detectat |
| `users_count` | INTEGER | Usuaris enumerats |
| `shares_count` | INTEGER | Shares trobats |
| `sensitive_count` | INTEGER | Troballes sensibles |
| `raw_json` | TEXT | Informe complet en JSON |

### Format dels informes JSON

**SSH-Audit**

```json
{
  "target": "192.168.1.10",
  "port": 22,
  "audit": { "...": "sortida completa de ssh-audit -j" }
}
```

**Enum4linux**

```json
{
  "target_input": "192.168.1.10",
  "flags": ["-a"],
  "hosts": [
    {
      "host": "192.168.1.10",
      "domain": "WORKGROUP",
      "os": "Windows 6.1 (Samba 4.x)",
      "null_session": false,
      "users": [{ "name": "admin", "rid": "0x3e8" }],
      "rid_users": [],
      "groups": [{ "name": "Domain Users", "rid": "0x201" }],
      "shares": [
        { "name": "IPC$", "type": "IPC", "comment": "", "accessible": false }
      ],
      "password_policy": [
        { "rule": "Longitud mínima contrasenya", "value": "5" }
      ]
    }
  ]
}
```

---

## 11. Arquitectura interna

### Components principals

| Element | Funció |
|---------|--------|
| `MainApp(tk.Tk)` | Finestra principal; construeix la interfície i conté tota la lògica |
| `_setup_style` | Defineix el tema visual (colors, botons, taules, pestanyes) |
| `_build_*_tab` | Un mètode per construir cada mòdul |
| `_make_card`, `_make_terminal`, `_make_page_header` | Components visuals reutilitzables |
| `_run_async` | Executa operacions de xarxa (Shodan) en un fil, sense bloquejar la UI |
| `set_status` | Actualitza la barra d'estat amb text i color |

### Model d'execució

- Les tasques llargues (Shodan, Nmap, Harvester, SSH-Audit, Enum4linux) s'executen en **fils daemon**.
- Els fils **mai toquen la interfície directament**: ho fan mitjançant `self.after(0, ...)`, que programa l'actualització al fil principal.
- Les eines externes s'invoquen amb `subprocess` (sortida en temps real o captura completa, segons el mòdul).

### Flux d'un mòdul de subprocés

```
Botó → validació d'entrada → construcció de l'ordre
     → fil de treball → subprocess.Popen
     → línia a línia → self.after → consola
     → codi de sortida → barra d'estat → reactivació de botons
```

---

## 12. Resolució de problemes

| Problema | Causa probable | Solució |
|----------|----------------|---------|
| *Aquesta funció requereix un pla de pagament* | La clau de Shodan és gratuïta | Es fa servir InternetDB; per a la cerca completa cal un pla de pagament |
| *Clau API invàlida* | Clau incorrecta o caducada | Revisa el camp de la capçalera o la variable `SHODAN_API_KEY` |
| *IP no pública* | S'ha introduït una IP privada | Shodan només consulta IP públiques |
| *No s'ha trobat l'executable `nmap`* | Nmap no instal·lat o fora del `PATH` | Instal·la'l i reinicia l'aplicació |
| *No s'ha trobat `theHarvester`* | No instal·lat al venv ni al `PATH` | `pip install git+https://github.com/laramies/theHarvester.git` |
| *No s'ha trobat `ssh-audit`* | No instal·lat | `pip install ssh-audit` |
| *No s'ha trobat `enum4linux`* | No instal·lat | `sudo apt install enum4linux` |
| *La sortida de ssh-audit no és JSON vàlid* | Versió antiga o servidor que no respon | Actualitza `ssh-audit` i comprova la connectivitat |
| El logotip no apareix | Falta `logo.png` | Col·loca `logo.png` al costat de `app.py` |
| Les tipografies es veuen diferents | Fonts no instal·lades | L'app tria la millor disponible; instal·la *Inter* o *Cascadia Code* si ho vols |
| No s'obre la finestra a Linux | Falta Tkinter | `sudo apt install python3-tk` |

---

## 13. Bones pràctiques de seguretat

- **No deixis la API Key escrita al codi.** Fes servir la variable d'entorn `SHODAN_API_KEY` i, si la clau ha estat compartida o pujada a un repositori, regenera-la des del teu compte de Shodan.
- **Treballa només amb autorització.** Documenta l'abast i el permís abans de cada auditoria.
- **Protegeix la base de dades.** `ssh_audits.db` conté informes complets de sistemes auditats: emmagatzema-la en un lloc controlat i fes-ne còpies de seguretat segures.
- **Revisa els informes exportats.** Els JSON poden incloure noms d'usuari, shares i configuracions sensibles; no els enviïs per canals no segurs.
- **Escaneja amb criteri.** Els escaneigs agressius (`-p-`, `--script vuln`) poden ser detectats o afectar serveis fràgils.

---

© MFS s.l. · Security Audit & Recon Suite
