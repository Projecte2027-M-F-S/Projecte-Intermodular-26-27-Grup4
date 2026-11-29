# Documentació de la landing page — MFS Auditoria de Ciberseguretat

> Projecte Intermodular · ASIX · Perfil de Ciberseguretat
> Lloc web: *https://projecte2027-m-f-s.github.io/Projecte-Intermodular-26-27-Grup4/Landingpage/landing_page.html*

## Index

1. [Hosting i tecnologies utilitzades](#1-hosting-i-tecnologies-utilitzades)
2. [Funcionalitat](#2-funcionalitat)
3. [Codi font](#3-codi-font)
4. [Base de dades](#4-base-de-dades)

---

## 1. Hosting i tecnologies utilitzades

### 1.1 Arquitectura general

La web és una **pàgina estàtica** (sense servidor propi). Tota la lògica s'executa al navegador del client i es connecta a serveis al núvil mitjançant APIs.

```
┌──────────────────────┐        HTTPS         ┌─────────────────────────┐
│  Navegador (client)  │ ───────────────────► │     GitHub Pages        │
│  HTML + CSS + JS     │ ◄─────────────────── │  (fitxers estàtics)     │
└─────────┬────────────┘                      └─────────────────────────┘
          │
          │ API REST (supabase-js)
          ▼
┌──────────────────────────────────────────┐
│ Supabase                                 │
│  · Auth (registre / login)               │
│  · PostgreSQL + Row Level Security (RLS) │
└──────────────────────────────────────────┘
          │
          │ (pròximament) API
          ▼
┌──────────────────────┐
│ Web3Forms            │──► Correu electrònic de l'equip MFS
└──────────────────────┘
```

<img width="1890" height="1006" alt="image" src="https://github.com/user-attachments/assets/13157c71-34d1-426d-8417-a0e48ca4f5d6" />

### 1.2 Tecnologies

| Tecnologia | Funció | Descripció |
|---|---|---|
| **HTML5, CSS3 i JavaScript** (Frontend) | Interfície i lògica | Formen l'estructura visual, el disseny adaptable (*responsive*) i la lògica interactiva de la web al navegador del client, sense necessitat d'instal·lar llibreries pesades. |
| **GitHub Pages** (Allotjament web) | Hosting | Serveix els fitxers estàtics de la pàgina de forma gratuïta, ràpida i amb certificat de seguretat **HTTPS** integrat. |
| **Supabase** (Base de dades i autenticació) | Backend al núvol | Actua com a backend sobre **PostgreSQL**. Gestiona el registre i l'inici de sessió dels usuaris i emmagatzema els pressupostos amb regles de seguretat (**Row Level Security**) que diferencien entre clients i administradors. |
| **Web3Forms** (Notificacions per correu) | Formulari de contacte | Connecta el formulari públic de contacte directament amb la safata d'entrada mitjançant una API, permetent rebre avisos per correu des d'una web estàtica. *(Pendent d'integrar, vegeu l'apartat 2.6.)* |

### 1.3 Recursos externs

- **Google Fonts:** tipografies *Inter* (text) i *Orbitron* (títols, estètica tecnològica).
- **supabase-js v2:** carregada des del CDN de jsDelivr (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2`).
- **Google Drive:** allotja el fitxer descarregable de l'eina Python.

### 1.4 Desplegament a GitHub Pages

1. Crear un repositori a GitHub i pujar-hi els fitxers a l'arrel: `index.html` (el fitxer `landing_page.html` s'ha de renomenar), `styles.css`, `script.js` i les imatges (`logo-mfs.png`, `mohamed.png`, `ferran.jpg`, `deivi.jpg`).
2. Anar a **Settings → Pages**.
3. A *Source* seleccionar la branca (`main`) i la carpeta `/ (root)`.
4. Desar. En uns minuts la web queda publicada amb HTTPS.


---

## 2. Funcionalitat

### 2.1 Estructura de la pàgina

La landing és d'una sola pàgina (*single page*) amb navegació per ancoratges. Les seccions són:

| Secció | Ancoratge | Contingut |
|---|---|---|
| Inici (*hero*) | `#inici` | Missatge principal, botons d'acció, indicadors de confiança i panell tipus terminal animat. |
| Franja de sectors | — | PIMES, Despatxos, Comerç, Educació, Serveis professionals. |
| Serveis | `#serveis` | 6 targetes: auditoria de xarxa, pentesting, hardening, anàlisi de vulnerabilitats, resposta a incidents i formació. |
| Sobre nosaltres | `#sobre` | Presentació de MFS i procés de treball en 4 fases (Descobriment, Anàlisi, Informe, Millora). |
| Equip | `#equip` | 3 targetes amb foto, rol i descripció dels cofundadors. |
| Tarifes | `#tarifes` | 3 plans: Essencial (349 €), Professional (699 €, el més recomanat) i Empresa (a mida). |
| Notícies | `#noticies` | 3 articles destacats sobre vulnerabilitats, *phishing* i *hardening*. |
| Descàrregues | `#descarregues` | Enllaç de descàrrega de l'eina Python de MFS. |
| Àrea privada | `#areaPrivada` | Només visible amb sessió iniciada (vegeu 2.4). |
| Contacte | `#contacte` | Dades de contacte i formulari de consulta. |

Secció *hero* (inici).
><img width="1346" height="677" alt="image" src="https://github.com/user-attachments/assets/b9ba8bc4-8dba-4050-9234-50a847178f6d" />

>Secció de serveis.
><img width="1346" height="677" alt="image" src="https://github.com/user-attachments/assets/78f793d8-8d51-45be-af36-fde8350fe4f9" />

>Seccions *Sobre nosaltres* i *Equip*.
><img width="1346" height="677" alt="image" src="https://github.com/user-attachments/assets/1034bed2-8167-4381-b71d-60939c078b47" />

>Secció de tarifes.
><img width="1346" height="677" alt="image" src="https://github.com/user-attachments/assets/f3bb3433-a496-4158-9615-3887f3770704" />

>Seccions de notícies i descàrregues.
> <img width="1144" height="571" alt="image" src="https://github.com/user-attachments/assets/57300db3-95b6-45a5-a07a-86390612bbf3" />

>Àrea privada client.
><img width="1345" height="616" alt="image" src="https://github.com/user-attachments/assets/7d54bb3c-4205-4f91-8d31-7f6db13727c3" />

>Àrea privada admin.
><img width="1345" height="607" alt="image" src="https://github.com/user-attachments/assets/bbd10e3b-34e0-483e-8d9e-b65f01b88ee1" />




### 2.2 Disseny i experiència d'usuari

- **Tema fosc** amb estètica de ciberseguretat (fons amb quadrícula, degradats blaus/cian, terminal animada amb efecte *scanline*).
- **Disseny adaptable (*responsive*):** el CSS inclou *media queries* per a pantalles grans (≥1500 px), tauletes (≤1100 px i ≤980 px), mòbils (≤680 px) i pantalles molt petites (≤380 px).
- **Menú de navegació fix** (*sticky*) que canvia d'aspecte en fer *scroll* i es converteix en menú hamburguesa (☰ / ✕) en mòbil.
- **Animacions d'aparició** (*reveal*) quan els elements entren a la pantalla, implementades amb `IntersectionObserver`.
- **Accessibilitat:** etiquetes `aria-label`, `aria-expanded`, `aria-hidden` als modals, i respecte de la preferència `prefers-reduced-motion` per reduir animacions.

>Experiencia desde un telefon mobil
>
><img width="330" height="527" alt="image" src="https://github.com/user-attachments/assets/d0fdffcb-8225-429a-ad75-d7e085c32680" />
><img width="330" height="527" alt="image" src="https://github.com/user-attachments/assets/b5810972-45be-4885-9434-52a2ac2e1e68" />


### 2.3 Registre i inici de sessió

Els usuaris poden crear un compte i accedir-hi mitjançant dos **modals** (finestres emergents) accessibles des de la barra de navegació:

- **Registrar-se:** demana nom complet, correu i contrasenya (mínim 6 caràcters). Es crea l'usuari a Supabase Auth i el nom es guarda a les metadades (`full_name`).
- **Accedir:** valida correu i contrasenya amb Supabase Auth. Si són correctes, es mostra l'àrea privada. Si no, apareix el missatge *"Credencials incorrectes."*
- **Sessió persistent:** en recarregar la pàgina, s'ajusta automàticament la sessió activa (`db.auth.getUser()`).
- **Sortir:** el botó *Sortir (nom)* tanca la sessió i recarrega la pàgina.

Quan es crea un compte, un *trigger* a la base de dades genera automàticament el perfil de l'usuari amb el rol `client` (vegeu apartat 4).

> Modal de registre.
><img width="337" height="374" alt="image" src="https://github.com/user-attachments/assets/8d678b95-b04d-43cd-b92e-4a16600066aa" />
> Modal d'inici de sessió.
><img width="340" height="316" alt="image" src="https://github.com/user-attachments/assets/68776d67-ce0f-42f5-ad4a-bacb0520ac43" />
> Barra de navegació amb la sessió iniciada per clients (botons *Els meus pressupostos* i *Sortir*).
> <img width="987" height="80" alt="image" src="https://github.com/user-attachments/assets/8740e832-3a1f-460c-b821-e0a712850f09" />
> Barra de navegació amb la sessió iniciada per administradors (botons *Panell Admin* i *Sortir*).
> <img width="987" height="80" alt="image" src="https://github.com/user-attachments/assets/2bf1e3a2-9a38-4369-98a7-0ef437c7692f" />



### 2.4 Àrea privada: gestió de pressupostos


L'àrea privada canvia segons el **rol** de l'usuari, que es llegeix de la taula `perfils`.

#### Rol client

- Pot **sol·licitar un nou pressupost** indicant: empresa, servei requerit (desplegable amb els 6 serveis) i detalls de la infraestructura/abast.
- Pot **consultar només els seus propis pressupostos** i veure l'estat de cadascun:
  - ⏳ *Pendent de revisió*
  - ✅ *Pressupostat* (amb l'import)
  - ❌ *Oferta rebutjada*
- Veu la **resposta de l'equip MFS** (comentari/condicions) quan n'hi ha.

>Àrea client amb el formulari de nova sol·licitud.
>
><img width="479" height="518" alt="image" src="https://github.com/user-attachments/assets/8a80a73f-fa24-4408-9805-082de49cc4f2" />

>Llista de pressupostos del client amb diferents estats.
>
> <img width="619" height="427" alt="image" src="https://github.com/user-attachments/assets/820bd3ac-2687-42e9-aa0a-5da04fc22739" />


#### Rol administrador

- Veu **totes les sol·licituds** de tots els clients, amb el nom i correu del client.
- Per a cada sol·licitud pot introduir un **import (€)** i un **comentari**, i prendre una decisió:
  - **Enviar pressupost** (obliga a indicar un import vàlid major que 0).
  - **Rebutjar oferta** (afegeix un missatge per defecte si no s'escriu cap comentari).
- El formulari de nova sol·licitud s'oculta i la llista ocupa tot l'ample.

> Panell d'administració amb la llista de sol·licituds i els controls d'import i resposta.
>
> <img width="941" height="644" alt="image" src="https://github.com/user-attachments/assets/87d5013b-2d95-4ad0-9389-1a954c16e376" />


### 2.5 Seguretat al frontend

- Tot el contingut que ve de la base de dades es mostra a través de la funció `esc()`, que **escapa caràcters HTML** (`& < > " '`) per prevenir atacs **XSS**.
- La clau pública (`anon key`) de Supabase és visible al codi per disseny; la seguretat real la garanteixen les polítiques **RLS** de la base de dades (vegeu apartat 4), no l'amagament de la clau.

### 2.6 Formulari de contacte (pendent)

> ⚠️ **Aquest formulari encara no és funcional i es corregirà pròximament.**

El formulari públic de la secció *Contacte* (nom, empresa, correu, servei d'interès, missatge i acceptació de la política de privacitat) **encara no envia correus**. De moment, en prémer *Enviar consulta* només mostra un avís que indica que, per demanar un pressupost formal, cal registrar-se o accedir al compte.

La integració amb **Web3Forms** (API que reenvia el formulari a la safata d'entrada de l'equip) està prevista i s'implementarà en una propera versió.

> Formulari de contacte i missatge d'avís que mostra actualment.
> <img width="1003" height="459" alt="image" src="https://github.com/user-attachments/assets/26142e35-17b2-4035-bc82-7cbc324a50f1" />


---

## 3. Codi font

### 3.1 Estructura de fitxers

```
/
├── index.html        (landing_page.html)  Estructura i contingut
├── styles.css                              Disseny i responsive
├── script.js                               Lògica i connexió amb Supabase
├── database.sql                            Script de la base de dades
├── logo-mfs.png                            Logotip
├── mohamed.png / ferran.jpg / deivi.jpg    Fotos de l'equip
```

### 3.2 `landing_page.html`: estructura

- Document en català (`lang="ca"`) amb metaetiquetes de *viewport* i descripció SEO.
- Càrrega de tipografies de Google Fonts, `styles.css` i, al final del `body`, la llibreria `supabase-js` i `script.js`.
- Estructura semàntica: `<header>`, `<main>` amb una `<section>` per bloc, `<footer>` i els dos modals (`registerModal` i `loginModal`).
- Els elements que `script.js` manipula es localitzen per `id` (p. ex. `navToggle`, `navLinks`, `areaPrivada`, `quoteRequestForm`, `quotesList`, `contactForm`).

### 3.3 `styles.css`: disseny

- **Variables CSS** a `:root` per mantenir la paleta coherent:

| Variable | Valor | Ús |
|---|---|---|
| `--bg` | `#05080d` | Fons principal |
| `--blue` / `--blue2` | `#00b8ff` / `#0086ff` | Color d'accent i botons |
| `--cyan` | `#51e0ff` | Detalls i etiquetes |
| `--muted` | `#9eb0c5` | Text secundari |
| `--line` | `rgba(125,190,255,.16)` | Vores |
| `--radius` | `20px` | Arrodoniment de targetes |

- Components reutilitzables: `.btn` (`.btn-primary`, `.btn-ghost`), `.card`, `.price-card`, `.team-card`, `.news-card`, `.modal`.
- Maquetació amb **CSS Grid** i **Flexbox**.
- Animacions amb `@keyframes` (línia d'escaneig de la terminal) i transicions.

### 3.4 `script.js`: lògica

| Bloc | Funció |
|---|---|
| Configuració Supabase | Crea el client `db` amb l'URL del projecte i la clau pública `anon`. |
| `esc()` | Escapa HTML per evitar XSS. |
| Menú i animacions | Canvi d'estil del *header* en fer *scroll*, menú mòbil i `IntersectionObserver` per als elements `.reveal`. |
| Modals | `openModal()` / `closeModal()`; es tanquen amb la ✕, clicant fora o amb la tecla *Esc*. |
| Registre / login | `db.auth.signUp()` i `db.auth.signInWithPassword()`. |
| `inicializarSesion(user)` | Obté el rol, actualitza la barra de navegació i adapta l'àrea privada (client o admin). |
| Formulari de pressupost | `db.from('pressupostos').insert(...)` amb les dades del client autenticat. |
| `cargarPresupuestos()` | Consulta i pinta les targetes de pressupostos; RLS filtra automàticament què pot veure cada usuari. |
| `responderPresupuesto()` | (Admin) Actualitza estat, import i resposta d'un pressupost. |
| Formulari de contacte | Mostra un avís informatiu (pendent d'integrar amb Web3Forms). |


---

## 4. Base de dades

La base de dades és **PostgreSQL** gestionada per **Supabase**. Es crea executant l'script SQL des de l'**SQL Editor** de Supabase.

>SQL Editor de Supabase amb l'script executat.
><img width="1354" height="753" alt="image" src="https://github.com/user-attachments/assets/fd4c4e74-e45c-4281-8e9b-ea9aeff2f193" />

> Table Editor* mostrant les taules `perfils` i `pressupostos`.
> <img width="444" height="492" alt="image" src="https://github.com/user-attachments/assets/6dedbd5a-9b96-432a-9c3f-1c4586550252" />


### 4.1 Taules

#### `perfils`

Perfil públic de cada usuari, lligat a `auth.users` (taula interna d'autenticació de Supabase).

| Columna | Tipus | Descripció |
|---|---|---|
| `id` | UUID (PK) | Referència a `auth.users(id)`; s'elimina en cascada. |
| `email` | TEXT | Correu de l'usuari. |
| `nom_complet` | TEXT | Nom complet (o la part del correu abans de `@` si no n'hi ha). |
| `rol` | TEXT | `'client'` (per defecte) o `'admin'`. |
| `created_at` | TIMESTAMPTZ | Data de creació. |

#### `pressupostos`

Sol·licituds de pressupost dels clients.

| Columna | Tipus | Descripció |
|---|---|---|
| `id` | UUID (PK) | Identificador generat automàticament. |
| `client_id` | UUID | Usuari que fa la sol·licitud (FK a `auth.users`). |
| `client_nom` | TEXT | Nom del client. |
| `client_email` | TEXT | Correu del client. |
| `empresa` | TEXT | Empresa del client. |
| `servei` | TEXT | Servei sol·licitat. |
| `descripcio` | TEXT | Detalls de la infraestructura / abast. |
| `estat` | TEXT | `'pendent'` (per defecte), `'acceptat'` o `'rebutjat'`. |
| `preu_estimat` | NUMERIC(10,2) | Import proposat per l'administrador. |
| `resposta_admin` | TEXT | Comentari de l'administrador. |
| `created_at` | TIMESTAMPTZ | Data de creació. |

### 4.2 Automatització: creació de perfils

La funció `handle_new_user()` i el *trigger* `on_auth_user_created` s'executen **cada cop que es registra un usuari** a `auth.users` i inserten automàticament la fila corresponent a `perfils` amb el rol `client`. L'script també sincronitza els usuaris que ja existien sense perfil.

### 4.3 Seguretat: Row Level Security (RLS)

RLS està activat a les dues taules. Les regles apliquen el principi de **mínim privilegi**:

| Taula | Operació | Qui pot | Condició |
|---|---|---|---|
| `perfils` | SELECT | Usuari autenticat | Només el seu propi perfil (`auth.uid() = id`). |
| `pressupostos` | INSERT | Usuari autenticat | Només pot crear sol·licituds a nom seu (`auth.uid() = client_id`). |
| `pressupostos` | SELECT | Usuari autenticat | El client veu només els seus; l'**admin** els veu tots. |
| `pressupostos` | UPDATE | **Només admin** | Respondre, posar preu o canviar l'estat. |

Els usuaris anònims (no autenticats) no tenen cap política definida i, per tant, **no poden llegir ni modificar dades**.

### 4.4 Com crear un administrador

Per defecte tots els usuaris són `client`. Per convertir un usuari en administrador s'ha d'executar manualment al SQL Editor (substituint el correu):

```sql
UPDATE public.perfils
SET rol = 'admin'
WHERE email = 'correu@exemple.com';
```

> Taula `perfils` amb un usuari amb rol `admin`.
> 
><img width="1090" height="215" alt="image" src="https://github.com/user-attachments/assets/419d25ee-d206-43d9-b517-a2d50850ecb0" />

> Taula `pressupostos` amb sol·licituds de prova.
> 
> <img width="1090" height="250" alt="image" src="https://github.com/user-attachments/assets/650f8158-876d-4c80-bbbf-a2dfb2d9039e" />


### 4.5 Revisió pendent: coherència entre `script.js` i l'script SQL

> Durant la redacció d'aquesta documentació s'han detectat **diferències de noms** entre el codi JavaScript i l'esquema SQL. Cal unificar-los perquè l'àrea privada funcioni correctament:

| Concepte | A `script.js` | A l'SQL |
|---|---|---|
| Nom a `perfils` | `nom` | `nom_complet` |
| Data de creació | `creat_el` | `created_at` |
| Import del pressupost | `import_ofert` | `preu_estimat` |
| Estat acceptat | `'pressupostat'` | `'acceptat'` |

Hi ha dues opcions: adaptar el JavaScript als noms de l'SQL o bé renombrar les columnes a la base de dades. Cal també ampliar el `CHECK` de `estat` si es manté el valor `'pressupostat'`.

---

